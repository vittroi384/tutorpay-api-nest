import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Grade, GRADES, PAY_TYPES, PayType, Role, ROLES } from '../common/domain';
import { IsHalfStep } from '../common/validators';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class RateItemDto {
  @ApiProperty({ enum: GRADES, example: 'A' })
  @IsIn(GRADES)
  grade!: Grade;

  @ApiProperty({ enum: PAY_TYPES, example: 'IN_REGION' })
  @IsIn(PAY_TYPES)
  payType!: PayType;

  @ApiProperty({ enum: ROLES, example: 'MAIN' })
  @IsIn(ROLES)
  role!: Role;

  @ApiProperty({
    example: 50000,
    description: '기본 단가(원). 구간형이면 tierLimit 차시까지의 단가',
  })
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  amount!: number;

  @ApiPropertyOptional({
    example: 30000,
    nullable: true,
    description: 'tierLimit 초과 차시 단가(원). null 이면 전 차시 동일',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  amountAfter?: number | null;

  @ApiPropertyOptional({
    example: 2,
    nullable: true,
    description: '구간 경계 차시 (0.5 단위). 기본 2',
  })
  @IsOptional()
  @IsHalfStep()
  @Min(0.5)
  @Max(24)
  tierLimit?: number | null;
}

export class CreateRateTableDto {
  @ApiProperty({ example: '2026-07-01', description: '적용 시작일 (YYYY-MM-DD)' })
  @IsISO8601({ strict: true })
  @Matches(DATE_ONLY)
  effectiveFrom!: string;

  @ApiPropertyOptional({ example: '2026년 하반기 단가 개편', nullable: true })
  @IsOptional()
  @IsString()
  @Length(1, 200)
  note?: string | null;

  @ApiProperty({ type: [RateItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RateItemDto)
  items!: RateItemDto[];
}

export class RateTableQueryDto {
  @ApiPropertyOptional({ example: '2026-08-15', description: '이 날짜에 적용되는 버전 1건만 조회' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE_ONLY)
  date?: string;
}

export class RateItemResponseDto extends RateItemDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 1 })
  rateTableId!: number;
}

export class RateTableResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: '2026-07-01' })
  effectiveFrom!: string;

  @ApiProperty({ nullable: true, example: '2026년 하반기 단가 개편' })
  note!: string | null;

  @ApiProperty({ type: [RateItemResponseDto] })
  items!: RateItemResponseDto[];

  @ApiProperty({ example: '2026-06-20T09:00:00.000Z' })
  createdAt!: Date;
}
