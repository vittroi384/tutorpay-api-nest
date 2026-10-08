import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsIn, IsInt, IsISO8601, IsOptional, Matches, Max, Min, ValidateIf } from 'class-validator';
import {
  LECTURE_STATUSES,
  LectureStatus,
  PAY_TYPES,
  PayType,
  Role,
  ROLES,
  TAX_TYPES,
  TaxType,
} from '../common/domain';
import { IsHalfStep } from '../common/validators';

export class CreateLectureDto {
  @ApiPropertyOptional({ example: 1, nullable: true, description: '미배정이면 null 또는 생략' })
  @ValidateIf((_, v) => v !== null)
  @IsOptional()
  @IsInt()
  @Min(1)
  instructorId?: number | null;

  @ApiProperty({ example: '2026-03-10', description: 'YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @ApiProperty({ enum: PAY_TYPES, example: 'IN_REGION' })
  @IsIn(PAY_TYPES)
  payType!: PayType;

  @ApiProperty({ enum: ROLES, example: 'MAIN' })
  @IsIn(ROLES)
  role!: Role;

  @ApiProperty({ example: 2.5, description: '차시 (0.5 단위, 0.5 ~ 24)' })
  @IsHalfStep()
  @Min(0.5)
  @Max(24)
  sessions!: number;

  @ApiPropertyOptional({ enum: TAX_TYPES, example: 'BUSINESS', default: 'BUSINESS' })
  @IsOptional()
  @IsIn(TAX_TYPES)
  taxType?: TaxType;

  @ApiPropertyOptional({ enum: LECTURE_STATUSES, example: 'SCHEDULED', default: 'SCHEDULED' })
  @IsOptional()
  @IsIn(LECTURE_STATUSES)
  status?: LectureStatus;
}

export class UpdateLectureDto extends PartialType(CreateLectureDto) {}

export class LectureResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 1, nullable: true })
  instructorId!: number | null;

  @ApiProperty({ example: '2026-03-10' })
  date!: string;

  @ApiProperty({ enum: PAY_TYPES, example: 'IN_REGION' })
  payType!: PayType;

  @ApiProperty({ enum: ROLES, example: 'MAIN' })
  role!: Role;

  @ApiProperty({ example: 2.5 })
  sessions!: number;

  @ApiProperty({ enum: TAX_TYPES, example: 'BUSINESS' })
  taxType!: TaxType;

  @ApiProperty({ example: 50000, description: '스냅샷: 기본 단가' })
  unitPrice!: number;

  @ApiProperty({ example: 115000, description: '스냅샷: 세전' })
  grossAmount!: number;

  @ApiProperty({ example: 111205, description: '스냅샷: 세후 (원 단위 절사)' })
  netAmount!: number;

  @ApiProperty({ example: 1, nullable: true, description: '스냅샷: 적용 단가표 버전' })
  rateTableId!: number | null;

  @ApiProperty({ example: 3, nullable: true, description: '스냅샷: 적용 단가 칸' })
  rateItemId!: number | null;

  @ApiProperty({ enum: LECTURE_STATUSES, example: 'SCHEDULED' })
  status!: LectureStatus;

  @ApiProperty({ example: '2026-03-01T09:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-03-01T09:00:00.000Z' })
  updatedAt!: Date;
}
