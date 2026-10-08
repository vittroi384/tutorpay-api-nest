import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AlreadyLockedException, NotFoundDomainException } from '../common/exceptions';
import { Lecture } from '../lectures/lecture.entity';
import { MonthLockService } from './month-lock.service';
import { SettlementLock } from './settlement-lock.entity';
import { SettlementRowDto, SettlementSummaryDto, SettlementTotalsDto } from './settlement.dto';

interface RawRow {
  instructorId: number | null;
  instructorName: string | null;
  lectureCount: number;
  sessions: number;
  grossAmount: number;
  netAmount: number;
}

@Injectable()
export class SettlementsService {
  constructor(
    @InjectRepository(SettlementLock) private readonly locks: Repository<SettlementLock>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly monthLock: MonthLockService,
  ) {}

  /** 강사별 월 합계. 저장된 스냅샷을 더할 뿐 재계산하지 않는다 */
  async summary(year: number, month: number): Promise<SettlementSummaryDto> {
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const to =
      month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;

    const raw = await this.dataSource
      .getRepository(Lecture)
      .createQueryBuilder('l')
      .leftJoin('l.instructor', 'i')
      .select('i.id', 'instructorId')
      .addSelect('i.name', 'instructorName')
      .addSelect('COUNT(*)::int', 'lectureCount')
      .addSelect('COALESCE(SUM(l.sessions), 0)::float', 'sessions')
      .addSelect('COALESCE(SUM(l.gross_amount), 0)::int', 'grossAmount')
      .addSelect('COALESCE(SUM(l.net_amount), 0)::int', 'netAmount')
      .where('l.date >= :from AND l.date < :to', { from, to })
      .groupBy('i.id')
      .addGroupBy('i.name')
      .orderBy('i.name', 'ASC', 'NULLS LAST')
      .getRawMany<RawRow>();

    const rows: SettlementRowDto[] = [];
    let unassignedCount = 0;
    const totals: SettlementTotalsDto = {
      lectureCount: 0,
      sessions: 0,
      grossAmount: 0,
      withholding: 0,
      netAmount: 0,
    };
    for (const r of raw) {
      if (r.instructorId === null || r.instructorName === null) {
        unassignedCount += r.lectureCount;
        continue;
      }
      const withholding = r.grossAmount - r.netAmount;
      rows.push({
        instructorId: r.instructorId,
        instructorName: r.instructorName,
        lectureCount: r.lectureCount,
        sessions: r.sessions,
        grossAmount: r.grossAmount,
        withholding,
        netAmount: r.netAmount,
      });
      totals.lectureCount += r.lectureCount;
      totals.sessions += r.sessions;
      totals.grossAmount += r.grossAmount;
      totals.withholding += withholding;
      totals.netAmount += r.netAmount;
    }

    const lock = await this.locks.findOneBy({ year, month });
    return {
      year,
      month,
      locked: lock !== null,
      lockedAt: lock?.lockedAt ?? null,
      rows,
      totals,
      unassignedCount,
    };
  }

  /** 월 확정. 같은 달의 강의 쓰기와 advisory lock 으로 직렬화된다 */
  async lock(year: number, month: number, actor: string): Promise<SettlementLock> {
    return this.dataSource.transaction(async (manager) => {
      const now = await this.monthLock.acquire(manager, [{ year, month }]);
      if (await manager.existsBy(SettlementLock, { year, month })) {
        throw new AlreadyLockedException(year, month);
      }
      const saved = await manager.save(
        manager.create(SettlementLock, { year, month, lockedBy: actor, lockedAt: now }),
      );
      await this.audit.record(manager, {
        entity: 'settlement_lock',
        entityId: `${year}-${month}`,
        action: 'lock',
        before: null,
        after: saved,
        actor,
        at: now,
      });
      return saved;
    });
  }

  async unlock(year: number, month: number, actor: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const now = await this.monthLock.acquire(manager, [{ year, month }]);
      const existing = await manager.findOneBy(SettlementLock, { year, month });
      if (!existing) throw new NotFoundDomainException('settlement_lock', `${year}-${month}`);
      await manager.delete(SettlementLock, { year, month });
      await this.audit.record(manager, {
        entity: 'settlement_lock',
        entityId: `${year}-${month}`,
        action: 'unlock',
        before: existing,
        after: null,
        actor,
        at: now,
      });
    });
  }
}
