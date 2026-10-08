import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Grade } from '../common/domain';

@Entity('instructors')
@Unique('instructors_name_uq', ['name'])
export class Instructor {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'text' })
  name!: string;

  /** null = 등급 미등록. 계산 시 단가 0 (원본 TutorPay 규칙) */
  @Column({ type: 'text', nullable: true })
  grade!: Grade | null;

  /** 지역 그룹. 참고 정보로만 보관하며 이 축소판의 단가 계산에는 쓰지 않는다 */
  @Column({ name: 'region_group', type: 'text', nullable: true })
  regionGroup!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
