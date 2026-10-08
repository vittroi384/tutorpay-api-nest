import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { Grade, GRADES, PAY_TYPES, PayType, Role, ROLES, TaxType } from '../common/domain';
import { Instructor } from '../instructors/instructor.entity';
import { InstructorsService } from '../instructors/instructors.service';
import { LecturesService } from '../lectures/lectures.service';
import { RateItemDto } from '../rate-tables/rate-table.dto';
import { RateTablesService } from '../rate-tables/rate-tables.service';

const ACTOR = 'seed';

/** 가상 강사 5명. 이름은 임의로 만든 것이며 실존 인물과 무관하다 */
const INSTRUCTORS: { name: string; grade: Grade | null; regionGroup: string | null }[] = [
  { name: '김가온', grade: 'S', regionGroup: '북부' },
  { name: '이나래', grade: 'A', regionGroup: '북부' },
  { name: '박다솜', grade: 'A', regionGroup: '남부' },
  { name: '최라온', grade: 'B', regionGroup: null },
  { name: '정마루', grade: 'RESEARCHER', regionGroup: '남부' },
];

const BASE_BY_GRADE: Record<Grade, number> = { S: 60_000, A: 50_000, B: 40_000, RESEARCHER: 0 };
const EXTRA_BY_PAY_TYPE: Record<PayType, number> = {
  IN_REGION: 0,
  OUT_REGION: 10_000,
  CENTER: 0,
  WEEKEND: 20_000,
};

/** 등급 × 지급유형 × 역할 전체 칸. 주강사 관내/관외/센터는 2차시 초과 구간 단가 적용 */
function fullGrid(bump: number): RateItemDto[] {
  const items: RateItemDto[] = [];
  for (const grade of GRADES) {
    for (const payType of PAY_TYPES) {
      for (const role of ROLES) {
        const base = BASE_BY_GRADE[grade];
        const amount =
          base === 0 ? 0 : (role === 'MAIN' ? base : 35_000) + EXTRA_BY_PAY_TYPE[payType] + bump;
        const tiered = role === 'MAIN' && payType !== 'WEEKEND' && amount > 0;
        items.push({
          grade,
          payType,
          role,
          amount,
          amountAfter: tiered ? amount - 20_000 : null,
          tierLimit: tiered ? 2 : null,
        });
      }
    }
  }
  return items;
}

interface LectureSeed {
  instructor: number | null;
  date: string;
  payType: PayType;
  role: Role;
  sessions: number;
  taxType?: TaxType;
}

/** 20건: 5~6월은 v1, 7~8월은 v2 단가표로 계산되어 같은 조건이라도 금액이 다르다 */
const LECTURES: LectureSeed[] = [
  { instructor: 0, date: '2026-05-04', payType: 'IN_REGION', role: 'MAIN', sessions: 2 },
  { instructor: 0, date: '2026-05-11', payType: 'IN_REGION', role: 'MAIN', sessions: 3 },
  { instructor: 1, date: '2026-05-06', payType: 'OUT_REGION', role: 'MAIN', sessions: 2.5 },
  {
    instructor: 1,
    date: '2026-05-13',
    payType: 'CENTER',
    role: 'MAIN',
    sessions: 2,
    taxType: 'OTHER',
  },
  { instructor: 2, date: '2026-05-07', payType: 'IN_REGION', role: 'ASSISTANT', sessions: 2 },
  { instructor: 3, date: '2026-05-09', payType: 'WEEKEND', role: 'MAIN', sessions: 4 },
  { instructor: 4, date: '2026-05-14', payType: 'IN_REGION', role: 'MAIN', sessions: 2 },
  { instructor: null, date: '2026-05-20', payType: 'IN_REGION', role: 'MAIN', sessions: 2 },
  { instructor: 0, date: '2026-06-01', payType: 'IN_REGION', role: 'MAIN', sessions: 2 },
  {
    instructor: 2,
    date: '2026-06-03',
    payType: 'IN_REGION',
    role: 'MAIN',
    sessions: 1.5,
    taxType: 'EXEMPT',
  },
  { instructor: 0, date: '2026-07-06', payType: 'IN_REGION', role: 'MAIN', sessions: 2 },
  { instructor: 0, date: '2026-07-13', payType: 'IN_REGION', role: 'MAIN', sessions: 3 },
  { instructor: 1, date: '2026-07-08', payType: 'OUT_REGION', role: 'MAIN', sessions: 2.5 },
  {
    instructor: 1,
    date: '2026-07-15',
    payType: 'CENTER',
    role: 'MAIN',
    sessions: 2,
    taxType: 'OTHER',
  },
  { instructor: 2, date: '2026-07-09', payType: 'IN_REGION', role: 'ASSISTANT', sessions: 2 },
  { instructor: 3, date: '2026-07-11', payType: 'WEEKEND', role: 'MAIN', sessions: 4 },
  { instructor: 4, date: '2026-07-16', payType: 'IN_REGION', role: 'MAIN', sessions: 2 },
  { instructor: 3, date: '2026-08-03', payType: 'IN_REGION', role: 'MAIN', sessions: 2 },
  {
    instructor: 2,
    date: '2026-08-05',
    payType: 'IN_REGION',
    role: 'MAIN',
    sessions: 1.5,
    taxType: 'EXEMPT',
  },
  { instructor: 1, date: '2026-08-12', payType: 'IN_REGION', role: 'ASSISTANT', sessions: 2 },
];

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const ds = app.get(DataSource);
    if ((await ds.getRepository(Instructor).count()) > 0) {
      console.log('seed: instructors already exist, nothing to do');
      return;
    }
    const instructors = app.get(InstructorsService);
    const rateTables = app.get(RateTablesService);
    const lectures = app.get(LecturesService);

    const ids: number[] = [];
    for (const i of INSTRUCTORS) ids.push((await instructors.create(i, ACTOR)).id);

    await rateTables.create(
      { effectiveFrom: '2026-01-01', note: '2026 상반기', items: fullGrid(0) },
      ACTOR,
    );
    await rateTables.create(
      { effectiveFrom: '2026-07-01', note: '2026 하반기 개편 (+5,000원)', items: fullGrid(5_000) },
      ACTOR,
    );

    for (const l of LECTURES) {
      await lectures.create(
        {
          instructorId: l.instructor === null ? null : ids[l.instructor],
          date: l.date,
          payType: l.payType,
          role: l.role,
          sessions: l.sessions,
          taxType: l.taxType,
        },
        ACTOR,
      );
    }
    console.log(`seed: ${ids.length} instructors, 2 rate tables, ${LECTURES.length} lectures`);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
