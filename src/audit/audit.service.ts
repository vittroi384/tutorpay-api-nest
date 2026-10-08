import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { AuditAction, AuditLog } from './audit-log.entity';

export interface AuditEntry {
  entity: string;
  entityId: number | string;
  action: AuditAction;
  before: object | null;
  after: object | null;
  actor: string;
  /** 트랜잭션 안에서 잡은 시각. 생략하면 DB 기본값(now()) */
  at?: Date;
}

/**
 * 감사 로그 기록. 호출자가 넘긴 EntityManager(= 진행 중인 트랜잭션)로 저장하므로
 * 본 데이터 변경과 이력이 같은 트랜잭션에서 함께 커밋되거나 함께 롤백된다.
 */
@Injectable()
export class AuditService {
  async record(manager: EntityManager, entry: AuditEntry): Promise<void> {
    const log = manager.create(AuditLog, {
      entity: entry.entity,
      entityId: String(entry.entityId),
      action: entry.action,
      before: entry.before ? toPlain(entry.before) : null,
      after: entry.after ? toPlain(entry.after) : null,
      actor: entry.actor,
      ...(entry.at ? { createdAt: entry.at } : {}),
    });
    await manager.save(log);
  }
}

/** 엔티티를 JSON 으로 직렬화 가능한 평면 객체로 (Date → ISO 문자열, 관계 객체 제거) */
function toPlain(value: object): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
}
