import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { ApiErrorResponses } from '../common/api-error.decorator';
import { DomainException } from '../common/exceptions';

export class HealthDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';

  @ApiProperty({ example: 'up' })
  db!: 'up';
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  /** DB ping. 실패하면 503 DB_UNAVAILABLE */
  @Get()
  @ApiOkResponse({ type: HealthDto })
  @ApiErrorResponses(503)
  async check(): Promise<HealthDto> {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new DomainException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'DB_UNAVAILABLE',
        'database ping failed',
      );
    }
    return { status: 'ok', db: 'up' };
  }
}
