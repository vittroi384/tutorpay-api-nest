import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { CalcModule } from '../calc/calc.module';
import { RateTablesModule } from '../rate-tables/rate-tables.module';
import { SettlementsModule } from '../settlements/settlements.module';
import { Lecture } from './lecture.entity';
import { LecturesController } from './lectures.controller';
import { LecturesService } from './lectures.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Lecture]),
    AuditModule,
    CalcModule,
    RateTablesModule,
    SettlementsModule,
  ],
  controllers: [LecturesController],
  providers: [LecturesService],
  exports: [LecturesService],
})
export class LecturesModule {}
