import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Actor } from '../common/actor.decorator';
import { ApiErrorResponses } from '../common/api-error.decorator';
import { CreateInstructorDto, InstructorResponseDto } from './instructor.dto';
import { InstructorsService } from './instructors.service';

@ApiTags('instructors')
@Controller('instructors')
export class InstructorsController {
  constructor(private readonly instructors: InstructorsService) {}

  @Post()
  @ApiCreatedResponse({ type: InstructorResponseDto })
  @ApiErrorResponses(400, 409)
  create(@Body() dto: CreateInstructorDto, @Actor() actor: string): Promise<InstructorResponseDto> {
    return this.instructors.create(dto, actor);
  }

  @Get(':id')
  @ApiOkResponse({ type: InstructorResponseDto })
  @ApiErrorResponses(404)
  findOne(@Param('id', ParseIntPipe) id: number): Promise<InstructorResponseDto> {
    return this.instructors.findOne(id);
  }
}
