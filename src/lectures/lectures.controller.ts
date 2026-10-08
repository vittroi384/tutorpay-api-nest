import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Actor } from '../common/actor.decorator';
import { ApiErrorResponses } from '../common/api-error.decorator';
import { CreateLectureDto, LectureResponseDto, UpdateLectureDto } from './lecture.dto';
import { LecturesService } from './lectures.service';

@ApiTags('lectures')
@Controller('lectures')
export class LecturesController {
  constructor(private readonly lectures: LecturesService) {}

  @Post()
  @ApiCreatedResponse({
    type: LectureResponseDto,
    description: '서버가 금액을 계산해 스냅샷으로 저장',
  })
  @ApiErrorResponses(400, 404, 409, 422)
  create(@Body() dto: CreateLectureDto, @Actor() actor: string): Promise<LectureResponseDto> {
    return this.lectures.create(dto, actor);
  }

  @Get(':id')
  @ApiOkResponse({ type: LectureResponseDto })
  @ApiErrorResponses(404)
  findOne(@Param('id', ParseIntPipe) id: number): Promise<LectureResponseDto> {
    return this.lectures.findOne(id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: LectureResponseDto, description: '금액 재계산. 잠긴 달이면 409' })
  @ApiErrorResponses(400, 404, 409, 422)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLectureDto,
    @Actor() actor: string,
  ): Promise<LectureResponseDto> {
    return this.lectures.update(id, dto, actor);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '삭제. 잠긴 달이면 409' })
  @ApiErrorResponses(404, 409)
  remove(@Param('id', ParseIntPipe) id: number, @Actor() actor: string): Promise<void> {
    return this.lectures.remove(id, actor);
  }
}
