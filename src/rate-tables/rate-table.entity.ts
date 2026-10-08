import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Grade, PayType, Role } from '../common/domain';

const numericToNumber = {
  to: (v: number | null): number | null => v,
  from: (v: string | null): number | null => (v === null ? null : Number(v)),
};

/** 단가표 버전. 개편은 새 버전 추가로만 하고 기존 버전은 수정하지 않는다 */
@Entity('rate_tables')
@Unique('rate_tables_effective_from_uq', ['effectiveFrom'])
export class RateTable {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'effective_from', type: 'date' })
  effectiveFrom!: string;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @OneToMany(() => RateItem, (item) => item.rateTable, { cascade: ['insert'] })
  items!: RateItem[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

/** 단가 칸: 등급 × 지급유형 × 역할. amount_after 가 있으면 tier_limit 차시 이후 구간 단가 */
@Entity('rate_items')
@Unique('rate_items_cell_uq', ['rateTableId', 'grade', 'payType', 'role'])
export class RateItem {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index('rate_items_table_idx')
  @Column({ name: 'rate_table_id', type: 'int' })
  rateTableId!: number;

  @ManyToOne(() => RateTable, (t) => t.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rate_table_id' })
  rateTable!: RateTable;

  @Column({ type: 'text' })
  grade!: Grade;

  @Column({ name: 'pay_type', type: 'text' })
  payType!: PayType;

  @Column({ type: 'text' })
  role!: Role;

  @Column({ type: 'int' })
  amount!: number;

  @Column({ name: 'amount_after', type: 'int', nullable: true })
  amountAfter!: number | null;

  @Column({
    name: 'tier_limit',
    type: 'numeric',
    precision: 4,
    scale: 1,
    nullable: true,
    transformer: numericToNumber,
  })
  tierLimit!: number | null;
}
