import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { MonthLockService } from './month-lock.service';
import { SettlementLock } from './settlement-lock.entity';
import { SettlementsController } from './settlements.controller';
import { SettlementsService } from './settlements.service';

@Module({
  imports: [TypeOrmModule.forFeature([SettlementLock]), AuditModule],
  controllers: [SettlementsController],
  providers: [SettlementsService, MonthLockService],
  exports: [MonthLockService],
})
export class SettlementsModule {}
