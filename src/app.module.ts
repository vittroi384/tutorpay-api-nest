import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from './audit/audit.module';
import { CalcModule } from './calc/calc.module';
import { buildDataSourceOptions } from './database/data-source';
import { HealthModule } from './health/health.module';
import { InstructorsModule } from './instructors/instructors.module';
import { LecturesModule } from './lectures/lectures.module';
import { RateTablesModule } from './rate-tables/rate-tables.module';
import { SettlementsModule } from './settlements/settlements.module';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({ useFactory: () => buildDataSourceOptions() }),
    HealthModule,
    AuditModule,
    CalcModule,
    InstructorsModule,
    RateTablesModule,
    SettlementsModule,
    LecturesModule,
  ],
})
export class AppModule {}
