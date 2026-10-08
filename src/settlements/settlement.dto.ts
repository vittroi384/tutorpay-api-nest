import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class YearMonthParamsDto {
  @ApiProperty({ example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @ApiProperty({ example: 3 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;
}

export class SettlementRowDto {
  @ApiProperty({ example: 1 })
  instructorId!: number;

  @ApiProperty({ example: '김가온' })
  instructorName!: string;

  @ApiProperty({ example: 4 })
  lectureCount!: number;

  @ApiProperty({ example: 9.5 })
  sessions!: number;

  @ApiProperty({ example: 455000 })
  grossAmount!: number;

  @ApiProperty({ example: 15015, description: '원천징수 = 세전 − 세후' })
  withholding!: number;

  @ApiProperty({ example: 439985 })
  netAmount!: number;
}

export class SettlementTotalsDto {
  @ApiProperty({ example: 20 })
  lectureCount!: number;

  @ApiProperty({ example: 42.5 })
  sessions!: number;

  @ApiProperty({ example: 2100000 })
  grossAmount!: number;

  @ApiProperty({ example: 69300 })
  withholding!: number;

  @ApiProperty({ example: 2030700 })
  netAmount!: number;
}

export class SettlementSummaryDto {
  @ApiProperty({ example: 2026 })
  year!: number;

  @ApiProperty({ example: 3 })
  month!: number;

  @ApiProperty({ example: false })
  locked!: boolean;

  @ApiProperty({ nullable: true, example: null })
  lockedAt!: Date | null;

  @ApiProperty({ type: [SettlementRowDto] })
  rows!: SettlementRowDto[];

  @ApiProperty({ type: SettlementTotalsDto, description: '배정된 강의 합계' })
  totals!: SettlementTotalsDto;

  @ApiProperty({ example: 1, description: '강사 미배정 강의 수 (금액 0, 합계 제외)' })
  unassignedCount!: number;
}

export class SettlementLockDto {
  @ApiProperty({ example: 2026 })
  year!: number;

  @ApiProperty({ example: 3 })
  month!: number;

  @ApiProperty({ example: 'admin' })
  lockedBy!: string;

  @ApiProperty({ example: '2026-04-02T01:00:00.000Z' })
  lockedAt!: Date;
}
