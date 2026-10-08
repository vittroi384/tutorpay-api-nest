import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { Grade, GRADES } from '../common/domain';

export class CreateInstructorDto {
  @ApiProperty({ example: '김가온', maxLength: 50 })
  @IsString()
  @Length(1, 50)
  name!: string;

  @ApiPropertyOptional({
    enum: GRADES,
    example: 'A',
    nullable: true,
    description: '미등록이면 null',
  })
  @IsOptional()
  @IsIn(GRADES)
  grade?: Grade | null;

  @ApiPropertyOptional({ example: '북부', nullable: true })
  @IsOptional()
  @IsString()
  @Length(1, 50)
  regionGroup?: string | null;
}

export class InstructorResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: '김가온' })
  name!: string;

  @ApiProperty({ enum: GRADES, nullable: true, example: 'A' })
  grade!: Grade | null;

  @ApiProperty({ nullable: true, example: '북부' })
  regionGroup!: string | null;

  @ApiProperty({ example: '2026-01-05T09:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-01-05T09:00:00.000Z' })
  updatedAt!: Date;
}
