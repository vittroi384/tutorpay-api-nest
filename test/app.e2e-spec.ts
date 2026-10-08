import { Server } from 'node:http';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { Response } from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

/* ------------------------------------------------------------------ helpers */

interface ErrorBody {
  code: string;
  message: string;
  details?: unknown;
}
interface IdBody {
  id: number;
}
interface LectureBody extends IdBody {
  instructorId: number | null;
  date: string;
  sessions: number;
  unitPrice: number;
  grossAmount: number;
  netAmount: number;
  rateTableId: number | null;
  rateItemId: number | null;
  updatedAt: string;
}
interface SummaryBody {
  locked: boolean;
  lockedAt: string | null;
  unassignedCount: number;
  rows: {
    instructorId: number;
    lectureCount: number;
    grossAmount: number;
    netAmount: number;
    withholding: number;
    sessions: number;
  }[];
  totals: {
    lectureCount: number;
    grossAmount: number;
    netAmount: number;
    withholding: number;
    sessions: number;
  };
}

/** supertest 의 `body: any` 를 호출부가 지정한 형태로 읽는다 */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const body = <T>(res: Response): T => res.body as T;

const ITEM = (grade: string, role: string, amount: number, amountAfter: number | null = null) => ({
  grade,
  payType: 'IN_REGION',
  role,
  amount,
  amountAfter,
  tierLimit: amountAfter === null ? undefined : 2,
});

const V1_ITEMS = [
  ITEM('A', 'MAIN', 50_000, 30_000),
  ITEM('A', 'ASSISTANT', 35_000),
  ITEM('B', 'MAIN', 40_000, 25_000),
];
const V2_ITEMS = [ITEM('A', 'MAIN', 60_000, 40_000), ITEM('A', 'ASSISTANT', 35_000)];

/* --------------------------------------------------------------------- suite */

describe('TutorPay API (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let api: () => request.Agent;

  let instructorA = 0;
  let instructorB = 0;
  let rateTableV1 = 0;
  let lectureMarch = 0;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be set for e2e tests');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication({ logger: ['error'] }));
    await app.init();
    ds = app.get(DataSource);
    await ds.runMigrations();
    await ds.query(
      'TRUNCATE lectures, rate_items, rate_tables, instructors, settlement_locks, audit_logs RESTART IDENTITY CASCADE',
    );
    const server = app.getHttpServer() as Server;
    server.setMaxListeners(100); // 동시성 테스트에서 supertest 가 요청마다 리스너를 붙인다
    api = () => request(server);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health pings the database', async () => {
    const res = await api().get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
  });

  it('returns the error envelope with VALIDATION_ERROR details on bad input', async () => {
    const res = await api()
      .post('/api/v1/instructors')
      .send({ name: '', grade: 'Z', unknownField: 1 })
      .expect(400);
    const err = body<ErrorBody>(res);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(err.details)).toBe(true);
    expect((err.details as string[]).join(' ')).toMatch(/grade/);
    expect((err.details as string[]).join(' ')).toMatch(/unknownField/);
  });

  it('creates and reads instructors, 404 with a coded envelope when missing', async () => {
    instructorA = body<IdBody>(
      await api()
        .post('/api/v1/instructors')
        .set('x-actor', 'tester')
        .send({ name: '김가온', grade: 'A', regionGroup: '북부' })
        .expect(201),
    ).id;
    instructorB = body<IdBody>(
      await api().post('/api/v1/instructors').send({ name: '이나래', grade: 'B' }).expect(201),
    ).id;

    const res = await api().get(`/api/v1/instructors/${instructorA}`).expect(200);
    expect(res.body).toMatchObject({ id: instructorA, name: '김가온', grade: 'A' });

    const missing = await api().get('/api/v1/instructors/9999').expect(404);
    expect(body<ErrorBody>(missing).code).toBe('INSTRUCTOR_NOT_FOUND');

    const dup = await api().post('/api/v1/instructors').send({ name: '김가온' }).expect(409);
    expect(body<ErrorBody>(dup).code).toBe('DUPLICATE');
  });

  it('rejects lecture creation when no rate table is effective yet (422)', async () => {
    const res = await api()
      .post('/api/v1/lectures')
      .send({
        instructorId: instructorA,
        date: '2026-03-10',
        payType: 'IN_REGION',
        role: 'MAIN',
        sessions: 2,
      })
      .expect(422);
    expect(body<ErrorBody>(res).code).toBe('RATE_TABLE_NOT_FOUND');
  });

  it('creates a rate table with items and resolves the effective version by date', async () => {
    rateTableV1 = body<IdBody>(
      await api()
        .post('/api/v1/rate-tables')
        .send({ effectiveFrom: '2026-01-01', note: 'v1', items: V1_ITEMS })
        .expect(201),
    ).id;

    const dupCell = await api()
      .post('/api/v1/rate-tables')
      .send({ effectiveFrom: '2026-02-01', items: [V1_ITEMS[0], V1_ITEMS[0]] })
      .expect(409);
    expect(body<ErrorBody>(dupCell).code).toBe('DUPLICATE');

    const byDate = await api().get('/api/v1/rate-tables').query({ date: '2026-03-01' }).expect(200);
    expect(body<IdBody[]>(byDate).map((t) => t.id)).toEqual([rateTableV1]);

    const tooEarly = await api()
      .get('/api/v1/rate-tables')
      .query({ date: '2025-12-31' })
      .expect(422);
    expect(body<ErrorBody>(tooEarly).code).toBe('RATE_TABLE_NOT_FOUND');
  });

  it('computes and snapshots amounts on the server (tier + 0.5 session + 3.3% tax)', async () => {
    const res = await api()
      .post('/api/v1/lectures')
      .set('x-actor', 'tester')
      .send({
        instructorId: instructorA,
        date: '2026-03-10',
        payType: 'IN_REGION',
        role: 'MAIN',
        sessions: 2.5,
        taxType: 'BUSINESS',
        // 클라이언트가 보낸 금액은 받지 않는다 (whitelist 위반 → 400 이 아니라 forbidNonWhitelisted 로 400)
      })
      .expect(201);
    const lecture = body<LectureBody>(res);
    lectureMarch = lecture.id;
    expect(lecture).toMatchObject({
      unitPrice: 50_000,
      grossAmount: 115_000, // 2 * 50000 + 0.5 * 30000
      netAmount: 111_205, // floor(115000 * 0.967)
      rateTableId: rateTableV1,
      sessions: 2.5,
    });
    expect(lecture.rateItemId).not.toBeNull();

    const tampered = await api()
      .post('/api/v1/lectures')
      .send({
        instructorId: instructorA,
        date: '2026-03-10',
        payType: 'IN_REGION',
        role: 'MAIN',
        sessions: 1,
        grossAmount: 1,
      })
      .expect(400);
    expect(body<ErrorBody>(tampered).code).toBe('VALIDATION_ERROR');

    const noCell = await api()
      .post('/api/v1/lectures')
      .send({
        instructorId: instructorB,
        date: '2026-03-10',
        payType: 'CENTER',
        role: 'MAIN',
        sessions: 1,
      })
      .expect(422);
    expect(body<ErrorBody>(noCell).code).toBe('RATE_ITEM_NOT_FOUND');
  });

  it('writes an audit log row with actor and before/after in the same transaction', async () => {
    const rows = await ds.query<{ actor: string; action: string; after: { id: number } | null }[]>(
      `SELECT actor, action, "after" FROM audit_logs WHERE entity = 'lecture' AND entity_id = $1`,
      [String(lectureMarch)],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actor: 'tester', action: 'create' });
    expect(rows[0]?.after?.id).toBe(lectureMarch);

    // 실패한 쓰기(422)는 본 데이터도 감사 로그도 남기지 않는다
    const failed = await ds.query<{ n: string }[]>(
      `SELECT COUNT(*)::text AS n FROM audit_logs WHERE entity = 'lecture' AND action = 'create'`,
    );
    expect(failed[0]?.n).toBe('1');
  });

  it('unassigned lecture has zero amounts and is recomputed when an instructor is assigned', async () => {
    const created = body<LectureBody>(
      await api()
        .post('/api/v1/lectures')
        .send({ date: '2026-03-11', payType: 'IN_REGION', role: 'ASSISTANT', sessions: 2 })
        .expect(201),
    );
    expect(created).toMatchObject({
      instructorId: null,
      unitPrice: 0,
      grossAmount: 0,
      netAmount: 0,
      rateTableId: null,
    });

    const assigned = body<LectureBody>(
      await api()
        .patch(`/api/v1/lectures/${created.id}`)
        .send({ instructorId: instructorA })
        .expect(200),
    );
    expect(assigned).toMatchObject({
      instructorId: instructorA,
      unitPrice: 35_000,
      grossAmount: 70_000,
      netAmount: 67_690,
    });

    const unassigned = body<LectureBody>(
      await api().patch(`/api/v1/lectures/${created.id}`).send({ instructorId: null }).expect(200),
    );
    expect(unassigned).toMatchObject({ instructorId: null, grossAmount: 0, rateTableId: null });
  });

  it('keeps stored snapshots unchanged after a new rate table version is added', async () => {
    const v2 = body<IdBody>(
      await api()
        .post('/api/v1/rate-tables')
        .send({ effectiveFrom: '2026-03-01', note: 'v2', items: V2_ITEMS })
        .expect(201),
    ).id;

    // 기존 강의는 그대로 (v1 스냅샷)
    const old = body<LectureBody>(await api().get(`/api/v1/lectures/${lectureMarch}`).expect(200));
    expect(old).toMatchObject({
      grossAmount: 115_000,
      netAmount: 111_205,
      rateTableId: rateTableV1,
    });

    // 같은 날짜의 새 강의는 v2 로 계산
    const fresh = body<LectureBody>(
      await api()
        .post('/api/v1/lectures')
        .send({
          instructorId: instructorA,
          date: '2026-03-10',
          payType: 'IN_REGION',
          role: 'MAIN',
          sessions: 2.5,
        })
        .expect(201),
    );
    expect(fresh).toMatchObject({ unitPrice: 60_000, grossAmount: 140_000, rateTableId: v2 });

    // 정산 합계도 저장된 스냅샷을 더할 뿐이다
    const summary = body<SummaryBody>(await api().get('/api/v1/settlements/2026/3').expect(200));
    const rowA = summary.rows.find((r) => r.instructorId === instructorA);
    expect(rowA).toMatchObject({ lectureCount: 2, grossAmount: 255_000, sessions: 5 });
    expect(summary.totals.grossAmount).toBe(255_000);
    expect(summary.totals.withholding).toBe(summary.totals.grossAmount - summary.totals.netAmount);
    expect(summary.unassignedCount).toBe(1);
    expect(summary.locked).toBe(false);
  });

  it('locking a month rejects every write into it with 409 MONTH_LOCKED until unlocked', async () => {
    const april = body<LectureBody>(
      await api()
        .post('/api/v1/lectures')
        .send({
          instructorId: instructorA,
          date: '2026-04-02',
          payType: 'IN_REGION',
          role: 'MAIN',
          sessions: 1,
        })
        .expect(201),
    );

    await api().post('/api/v1/settlements/2026/3/lock').set('x-actor', 'admin').expect(201);
    const again = await api().post('/api/v1/settlements/2026/3/lock').expect(409);
    expect(body<ErrorBody>(again).code).toBe('ALREADY_LOCKED');

    const expectLocked = (res: Response): void => {
      expect(body<ErrorBody>(res)).toMatchObject({
        code: 'MONTH_LOCKED',
        details: { year: 2026, month: 3 },
      });
    };
    expectLocked(
      await api().patch(`/api/v1/lectures/${lectureMarch}`).send({ sessions: 3 }).expect(409),
    );
    expectLocked(await api().delete(`/api/v1/lectures/${lectureMarch}`).expect(409));
    expectLocked(
      await api()
        .post('/api/v1/lectures')
        .send({
          instructorId: instructorA,
          date: '2026-03-20',
          payType: 'IN_REGION',
          role: 'MAIN',
          sessions: 1,
        })
        .expect(409),
    );
    // 다른 달의 강의를 잠긴 달로 옮기는 것도 거부
    expectLocked(
      await api().patch(`/api/v1/lectures/${april.id}`).send({ date: '2026-03-31' }).expect(409),
    );
    // 잠기지 않은 달의 쓰기는 영향 없음
    await api().patch(`/api/v1/lectures/${april.id}`).send({ sessions: 2 }).expect(200);

    const summary = body<SummaryBody>(await api().get('/api/v1/settlements/2026/3').expect(200));
    expect(summary.locked).toBe(true);
    expect(summary.lockedAt).not.toBeNull();

    await api().delete('/api/v1/settlements/2026/3/lock').expect(204);
    const gone = await api().delete('/api/v1/settlements/2026/3/lock').expect(404);
    expect(body<ErrorBody>(gone).code).toBe('SETTLEMENT_LOCK_NOT_FOUND');
    await api().patch(`/api/v1/lectures/${lectureMarch}`).send({ status: 'DONE' }).expect(200);
  });

  it('concurrent PATCH + lock: no write lands after the lock (advisory lock serialization)', async () => {
    const N = 24;
    const ids: number[] = [];
    for (let i = 0; i < N; i++) {
      ids.push(
        body<IdBody>(
          await api()
            .post('/api/v1/lectures')
            .send({
              instructorId: instructorA,
              date: '2026-05-04',
              payType: 'IN_REGION',
              role: 'MAIN',
              sessions: 1,
            })
            .expect(201),
        ).id,
      );
    }

    // PATCH 를 2ms 간격으로 흘려보내고 lock 은 그 한가운데(약 N ms 시점)에 끼워 넣는다.
    // 어느 요청이 먼저 advisory lock 을 잡는지는 매번 다르지만, 아래 검증은 순서와 무관한 불변식이다.
    const after = (ms: number, send: () => request.Test): Promise<Response> =>
      new Promise((resolve, reject) => {
        setTimeout(() => {
          send().then(resolve, (e: unknown) => {
            reject(e instanceof Error ? e : new Error(String(e)));
          });
        }, ms);
      });
    const patches = ids.map((id, i) =>
      after(i * 2, () =>
        api()
          .patch(`/api/v1/lectures/${id}`)
          .send({ sessions: 3, status: i % 2 ? 'DONE' : 'SCHEDULED' }),
      ),
    );
    const lockPromise = after(N, () =>
      api().post('/api/v1/settlements/2026/5/lock').set('x-actor', 'race'),
    );
    const [lockRes, ...patchRes] = await Promise.all([lockPromise, ...patches]);

    expect(lockRes.status).toBe(201);
    const lockedAt = new Date(body<{ lockedAt: string }>(lockRes).lockedAt).getTime();

    const statuses = patchRes.map((r) => r.status);
    expect(statuses.every((s) => s === 200 || s === 409)).toBe(true);

    for (let i = 0; i < N; i++) {
      const res = patchRes[i];
      const id = ids[i];
      if (!res || id === undefined) throw new Error('unreachable');
      const stored = body<LectureBody>(await api().get(`/api/v1/lectures/${id}`).expect(200));
      if (res.status === 200) {
        // 성공한 쓰기는 모두 잠금 시각 이전에 커밋됐다
        expect(stored.sessions).toBe(3);
        expect(new Date(stored.updatedAt).getTime()).toBeLessThan(lockedAt);
      } else {
        // 거부된 쓰기는 아무 흔적도 남기지 않았다
        expect(body<ErrorBody>(res).code).toBe('MONTH_LOCKED');
        expect(stored.sessions).toBe(1);
      }
    }

    // 감사 로그 기준으로도 잠금 이후의 강의 쓰기는 없다
    const late = await ds.query<{ n: string }[]>(
      `SELECT COUNT(*)::text AS n FROM audit_logs a
        WHERE a.entity = 'lecture' AND a.entity_id = ANY($1::text[])
          AND a.created_at > (SELECT locked_at FROM settlement_locks WHERE year = 2026 AND month = 5)`,
      [ids.map(String)],
    );
    expect(late[0]?.n).toBe('0');

    // 요약: 어느 쪽이 먼저였든 결과는 일관적이다
    const ok = statuses.filter((s) => s === 200).length;
    console.log(`race: ${ok} PATCH landed before the lock, ${N - ok} rejected with 409`);
    const rejected = statuses.filter((s) => s === 409).length;
    expect(ok + rejected).toBe(N);
  });

  it('deletes a lecture (204) and reports 404 afterwards', async () => {
    const created = body<IdBody>(
      await api()
        .post('/api/v1/lectures')
        .send({
          instructorId: instructorA,
          date: '2026-06-01',
          payType: 'IN_REGION',
          role: 'MAIN',
          sessions: 1,
        })
        .expect(201),
    );
    await api().delete(`/api/v1/lectures/${created.id}`).expect(204);
    const res = await api().get(`/api/v1/lectures/${created.id}`).expect(404);
    expect(body<ErrorBody>(res).code).toBe('LECTURE_NOT_FOUND');
  });

  it('unknown routes and bad path params use the same envelope', async () => {
    const res = await api().get('/api/v1/nothing-here').expect(404);
    expect(body<ErrorBody>(res).code).toBe('NOT_FOUND');
    const badMonth = await api().get('/api/v1/settlements/2026/13').expect(400);
    expect(body<ErrorBody>(badMonth).code).toBe('VALIDATION_ERROR');
  });
});
