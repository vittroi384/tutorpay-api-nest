import { Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Actor } from '../common/actor.decorator';
import { ApiErrorResponses } from '../common/api-error.decorator';
import { SettlementLockDto, SettlementSummaryDto, YearMonthParamsDto } from './settlement.dto';
import { SettlementsService } from './settlements.service';

@ApiTags('settlements')
@Controller('settlements')
export class SettlementsController {
  constructor(private readonly settlements: SettlementsService) {}

  @Get(':year/:month')
  @ApiOkResponse({ type: SettlementSummaryDto })
  @ApiErrorResponses(400)
  summary(@Param() { year, month }: YearMonthParamsDto): Promise<SettlementSummaryDto> {
    return this.settlements.summary(year, month);
  }

  @Post(':year/:month/lock')
  @ApiCreatedResponse({
    type: SettlementLockDto,
    description: '월 확정. 이후 그 달의 강의 쓰기는 409',
  })
  @ApiErrorResponses(400, 409)
  lock(
    @Param() { year, month }: YearMonthParamsDto,
    @Actor() actor: string,
  ): Promise<SettlementLockDto> {
    return this.settlements.lock(year, month, actor);
  }

  @Delete(':year/:month/lock')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '확정 해제' })
  @ApiErrorResponses(400, 404)
  unlock(@Param() { year, month }: YearMonthParamsDto, @Actor() actor: string): Promise<void> {
    return this.settlements.unlock(year, month, actor);
  }
}
