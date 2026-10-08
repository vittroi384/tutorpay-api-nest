import { Column, Entity, PrimaryColumn } from 'typeorm';

/** 월 정산 확정. 행이 존재하면 그 달은 잠긴 것 */
@Entity('settlement_locks')
export class SettlementLock {
  @PrimaryColumn({ type: 'int' })
  year!: number;

  @PrimaryColumn({ type: 'int' })
  month!: number;

  @Column({ name: 'locked_by', type: 'text' })
  lockedBy!: string;

  @Column({ name: 'locked_at', type: 'timestamptz' })
  lockedAt!: Date;
}
