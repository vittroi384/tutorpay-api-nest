import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { LectureStatus, PayType, Role, TaxType } from '../common/domain';
import { Instructor } from '../instructors/instructor.entity';
import { RateItem, RateTable } from '../rate-tables/rate-table.entity';

const numericToNumber = {
  to: (v: number): number => v,
  from: (v: string): number => Number(v),
};

/**
 * 강의 1건. unit_price / gross_amount / net_amount 와 rate_table_id / rate_item_id 는
 * 저장 시점 스냅샷이며, 이후 단가표가 바뀌어도 조회 시 재계산하지 않는다.
 */
@Entity('lectures')
@Index('lectures_date_idx', ['date'])
@Index('lectures_instructor_date_idx', ['instructorId', 'date'])
export class Lecture {
  @PrimaryGeneratedColumn()
  id!: number;

  /** null = 강사 미배정 (단가 0). 배정되면 재계산 */
  @Column({ name: 'instructor_id', type: 'int', nullable: true })
  instructorId!: number | null;

  @ManyToOne(() => Instructor, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'instructor_id' })
  instructor!: Instructor | null;

  @Column({ type: 'date' })
  date!: string;

  @Column({ name: 'pay_type', type: 'text' })
  payType!: PayType;

  @Column({ type: 'text' })
  role!: Role;

  @Column({ type: 'numeric', precision: 4, scale: 1, transformer: numericToNumber })
  sessions!: number;

  @Column({ name: 'tax_type', type: 'text' })
  taxType!: TaxType;

  @Column({ name: 'unit_price', type: 'int' })
  unitPrice!: number;

  @Column({ name: 'gross_amount', type: 'int' })
  grossAmount!: number;

  @Column({ name: 'net_amount', type: 'int' })
  netAmount!: number;

  /** 계산에 쓰인 단가표 버전 (스냅샷). 미배정이면 null */
  @Column({ name: 'rate_table_id', type: 'int', nullable: true })
  rateTableId!: number | null;

  @ManyToOne(() => RateTable, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'rate_table_id' })
  rateTable!: RateTable | null;

  /** 계산에 쓰인 단가 칸 (스냅샷) */
  @Column({ name: 'rate_item_id', type: 'int', nullable: true })
  rateItemId!: number | null;

  @ManyToOne(() => RateItem, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'rate_item_id' })
  rateItem!: RateItem | null;

  @Column({ type: 'text', default: 'SCHEDULED' })
  status!: LectureStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** 앱이 트랜잭션 시각으로 직접 기록 (UpdateDateColumn 대신) — 잠금 시각과 비교 가능해야 하므로 */
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
