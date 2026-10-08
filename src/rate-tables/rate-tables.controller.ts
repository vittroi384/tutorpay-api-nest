import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Actor } from '../common/actor.decorator';
import { ApiErrorResponses } from '../common/api-error.decorator';
import { CreateRateTableDto, RateTableQueryDto, RateTableResponseDto } from './rate-table.dto';
import { RateTablesService } from './rate-tables.service';

@ApiTags('rate-tables')
@Controller('rate-tables')
export class RateTablesController {
  constructor(private readonly rateTables: RateTablesService) {}

  @Post()
  @ApiCreatedResponse({ type: RateTableResponseDto })
  @ApiErrorResponses(400, 409)
  create(@Body() dto: CreateRateTableDto, @Actor() actor: string): Promise<RateTableResponseDto> {
    return this.rateTables.create(dto, actor);
  }

  /** `date` 가 있으면 그 날짜에 적용되는 버전 1건, 없으면 전체 버전 목록 */
  @Get()
  @ApiOkResponse({ type: [RateTableResponseDto] })
  @ApiErrorResponses(400, 422)
  async find(@Query() query: RateTableQueryDto): Promise<RateTableResponseDto[]> {
    if (query.date) return [await this.rateTables.findEffective(query.date)];
    return this.rateTables.findAll();
  }
}
