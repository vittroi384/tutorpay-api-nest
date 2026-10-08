import { MigrationInterface } from 'typeorm';
import { Init1791442129131 } from './1791442129131-Init';

/** glob 대신 명시 등록: ts-node 와 컴파일된 dist 양쪽에서 같은 목록을 쓴다 */
export const migrations: (new () => MigrationInterface)[] = [Init1791442129131];
