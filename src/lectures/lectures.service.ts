import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CalcService } from '../calc/calc.service';
import { PayType, Role, TaxType, yearMonthOf } from '../common/domain';
import { NotFoundDomainException } from '../common/exceptions';
import { Instructor } from '../instructors/instructor.entity';
import { RateTablesService } from '../rate-tables/rate-tables.service';
import { MonthLockService } from '../settlements/month-lock.service';
import { CreateLectureDto, UpdateLectureDto } from './lecture.dto';
import { Lecture } from './lecture.entity';

interface Snapshot {
  rateTableId: number | null;
  rateItemId: number | null;
  unitPrice: number;
  grossAmount: number;
  netAmount: number;
}

interface SnapshotInput {
  instructor: Instructor | null;
  date: string;
  payType: PayType;
  role: Role;
  sessions: number;
  taxType: TaxType;
}

/**
 * 강의 쓰기 경로. 모든 쓰기는 하나의 트랜잭션에서
 *   advisory lock 획득 → 잠긴 달 검사(409) → 서버 계산 → 스냅샷 저장 → 감사 로그
 * 순서로 진행된다. 클라이언트가 보낸 금액은 받지 않는다.
 */
@Injectable()
export class LecturesService {
  constructor(
    @InjectRepository(Lecture) private readonly repo: Repository<Lecture>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly calc: CalcService,
    private readonly rateTables: RateTablesService,
    private readonly monthLock: MonthLockService,
  ) {}

  async create(dto: CreateLectureDto, actor: string): Promise<Lecture> {
    return this.dataSource.transaction(async (manager) => {
      const now = await this.monthLock.guard(manager, [yearMonthOf(dto.date)]);
      const instructor = await this.resolveInstructor(manager, dto.instructorId ?? null);
      const taxType = dto.taxType ?? 'BUSINESS';
      const snapshot = await this.snapshot(manager, {
        instructor,
        date: dto.date,
        payType: dto.payType,
        role: dto.role,
        sessions: dto.sessions,
        taxType,
      });
      const saved = await manager.save(
        manager.create(Lecture, {
          instructorId: instructor?.id ?? null,
          date: dto.date,
          payType: dto.payType,
          role: dto.role,
          sessions: dto.sessions,
          taxType,
          status: dto.status ?? 'SCHEDULED',
          ...snapshot,
          createdAt: now,
          updatedAt: now,
        }),
      );
      await this.audit.record(manager, {
        entity: 'lecture',
        entityId: saved.id,
        action: 'create',
        before: null,
        after: saved,
        actor,
        at: now,
      });
      return saved;
    });
  }

  async update(id: number, dto: UpdateLectureDto, actor: string): Promise<Lecture> {
    return this.dataSource.transaction(async (manager) => {
      const lecture = await manager.findOneBy(Lecture, { id });
      if (!lecture) throw new NotFoundDomainException('lecture', id);
      const before = structuredClone(lecture);

      const date = dto.date ?? lecture.date;
      // 날짜가 바뀌면 원래 달과 새 달 모두 잠겨 있지 않아야 한다
      const now = await this.monthLock.guard(manager, [
        yearMonthOf(lecture.date),
        yearMonthOf(date),
      ]);

      const instructorId = dto.instructorId === undefined ? lecture.instructorId : dto.instructorId;
      const instructor = await this.resolveInstructor(manager, instructorId);
      const input: SnapshotInput = {
        instructor,
        date,
        payType: dto.payType ?? lecture.payType,
        role: dto.role ?? lecture.role,
        sessions: dto.sessions ?? lecture.sessions,
        taxType: dto.taxType ?? lecture.taxType,
      };
      const snapshot = await this.snapshot(manager, input);
      Object.assign(lecture, {
        instructorId: instructor?.id ?? null,
        date: input.date,
        payType: input.payType,
        role: input.role,
        sessions: input.sessions,
        taxType: input.taxType,
        status: dto.status ?? lecture.status,
        ...snapshot,
        updatedAt: now,
      });
      const saved = await manager.save(lecture);
      await this.audit.record(manager, {
        entity: 'lecture',
        entityId: id,
        action: 'update',
        before,
        after: saved,
        actor,
        at: now,
      });
      return saved;
    });
  }

  async remove(id: number, actor: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const lecture = await manager.findOneBy(Lecture, { id });
      if (!lecture) throw new NotFoundDomainException('lecture', id);
      const now = await this.monthLock.guard(manager, [yearMonthOf(lecture.date)]);
      await manager.delete(Lecture, { id });
      await this.audit.record(manager, {
        entity: 'lecture',
        entityId: id,
        action: 'delete',
        before: lecture,
        after: null,
        actor,
        at: now,
      });
    });
  }

  async findOne(id: number): Promise<Lecture> {
    const found = await this.repo.findOneBy({ id });
    if (!found) throw new NotFoundDomainException('lecture', id);
    return found;
  }

  private async resolveInstructor(
    manager: EntityManager,
    instructorId: number | null,
  ): Promise<Instructor | null> {
    if (instructorId === null) return null;
    const found = await manager.findOneBy(Instructor, { id: instructorId });
    if (!found) throw new NotFoundDomainException('instructor', instructorId);
    return found;
  }

  /** 강사 미배정·등급 미등록이면 단가표를 찾지 않고 0, 그 외에는 날짜에 맞는 버전으로 계산 */
  private async snapshot(manager: EntityManager, input: SnapshotInput): Promise<Snapshot> {
    const grade = input.instructor?.grade ?? null;
    if (grade === null) {
      return { rateTableId: null, rateItemId: null, unitPrice: 0, grossAmount: 0, netAmount: 0 };
    }
    const table = await this.rateTables.findEffective(input.date, manager);
    const result = this.calc.calculate({
      grade,
      payType: input.payType,
      role: input.role,
      sessions: input.sessions,
      taxType: input.taxType,
      items: table.items,
    });
    return {
      rateTableId: table.id,
      rateItemId: result.rateItemId,
      unitPrice: result.unitPrice,
      grossAmount: result.grossAmount,
      netAmount: result.netAmount,
    };
  }
}
