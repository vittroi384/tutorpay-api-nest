import 'dotenv/config';
import 'reflect-metadata';
import { DataSource, DataSourceOptions } from 'typeorm';
import { AuditLog } from '../audit/audit-log.entity';
import { Instructor } from '../instructors/instructor.entity';
import { Lecture } from '../lectures/lecture.entity';
import { RateItem, RateTable } from '../rate-tables/rate-table.entity';
import { SettlementLock } from '../settlements/settlement-lock.entity';
import { migrations } from './migrations';

export const ENTITIES = [Instructor, RateTable, RateItem, Lecture, SettlementLock, AuditLog];

/** 앱(Nest), 마이그레이션 CLI, 시드, e2e 가 모두 같은 옵션을 쓴다. synchronize 는 쓰지 않는다 */
export function buildDataSourceOptions(url = process.env.DATABASE_URL): DataSourceOptions {
  if (!url) throw new Error('DATABASE_URL is not set');
  return {
    type: 'postgres',
    url,
    entities: ENTITIES,
    migrations,
    synchronize: false,
    logging: false,
  };
}

/** typeorm CLI 진입점 (`npm run migration:generate`) */
export default new DataSource(buildDataSourceOptions());
