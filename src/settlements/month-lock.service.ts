import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { YearMonth } from '../common/domain';
import { MonthLockedException } from '../common/exceptions';
import { SettlementLock } from './settlement-lock.entity';

/** advisory lock 의 첫 번째 키. 다른 용도의 advisory lock 과 충돌하지 않도록 네임스페이스로 쓴다 */
const LOCK_NAMESPACE = 7_201;

/**
 * 월 단위 직렬화. 강의 쓰기와 정산 잠금이 같은 달을 두고 경합하지 않도록
 * 트랜잭션 범위 advisory lock(pg_advisory_xact_lock)을 잡는다.
 *
 * 행 잠금(SELECT ... FOR UPDATE)은 settlement_locks 행이 아직 없는 달(= 잠기지 않은 달)에는
 * 잡을 대상이 없어 경합을 막지 못하므로, 행 존재 여부와 무관한 advisory lock 을 쓴다.
 * 트랜잭션이 끝나면 자동 해제된다.
 */
@Injectable()
export class MonthLockService {
  /**
   * 주어진 달들의 advisory lock 을 (데드락 방지를 위해) 정렬된 순서로 획득하고,
   * 획득 직후의 DB 시각(clock_timestamp)을 돌려준다. 이 시각은 updated_at / locked_at /
   * audit created_at 에 쓰여 "잠금 이후에 커밋된 쓰기는 없다" 를 시각 비교로 검증할 수 있게 한다.
   */
  async acquire(manager: EntityManager, months: YearMonth[]): Promise<Date> {
    const keys = [...new Set(months.map((m) => m.year * 100 + m.month))].sort((a, b) => a - b);
    for (const key of keys) {
      await manager.query('SELECT pg_advisory_xact_lock($1, $2)', [LOCK_NAMESPACE, key]);
    }
    const rows = await manager.query<{ now: Date }[]>('SELECT clock_timestamp() AS now');
    return rows[0]?.now ?? new Date();
  }

  /** advisory lock 을 잡은 뒤 호출. 잠긴 달이면 409 */
  async assertUnlocked(manager: EntityManager, months: YearMonth[]): Promise<void> {
    for (const m of months) {
      const locked = await manager.existsBy(SettlementLock, { year: m.year, month: m.month });
      if (locked) throw new MonthLockedException(m.year, m.month);
    }
  }

  /** 쓰기 트랜잭션 진입 절차: 잠금 획득 → 잠긴 달 검사 → 트랜잭션 시각 반환 */
  async guard(manager: EntityManager, months: YearMonth[]): Promise<Date> {
    const now = await this.acquire(manager, months);
    await this.assertUnlocked(manager, months);
    return now;
  }
}
