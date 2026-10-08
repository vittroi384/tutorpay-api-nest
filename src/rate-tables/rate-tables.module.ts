import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { CalcModule } from '../calc/calc.module';
import { RateItem, RateTable } from './rate-table.entity';
import { RateTablesController } from './rate-tables.controller';
import { RateTablesService } from './rate-tables.service';

@Module({
  imports: [TypeOrmModule.forFeature([RateTable, RateItem]), AuditModule, CalcModule],
  controllers: [RateTablesController],
  providers: [RateTablesService],
  exports: [RateTablesService],
})
export class RateTablesModule {}
