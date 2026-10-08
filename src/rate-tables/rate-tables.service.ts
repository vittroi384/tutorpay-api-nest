import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CalcService } from '../calc/calc.service';
import {
  DuplicateException,
  NotFoundDomainException,
  RateTableNotFoundException,
} from '../common/exceptions';
import { CreateRateTableDto } from './rate-table.dto';
import { RateTable } from './rate-table.entity';

@Injectable()
export class RateTablesService {
  constructor(
    @InjectRepository(RateTable) private readonly repo: Repository<RateTable>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly calc: CalcService,
  ) {}

  async create(dto: CreateRateTableDto, actor: string): Promise<RateTable> {
    const cells = new Set<string>();
    for (const i of dto.items) {
      const key = `${i.grade}/${i.payType}/${i.role}`;
      if (cells.has(key)) throw new DuplicateException(`duplicate rate item ${key}`, { cell: key });
      cells.add(key);
    }
    return this.dataSource.transaction(async (manager) => {
      if (await manager.existsBy(RateTable, { effectiveFrom: dto.effectiveFrom })) {
        throw new DuplicateException(
          `rate table effective from ${dto.effectiveFrom} already exists`,
        );
      }
      const table = manager.create(RateTable, {
        effectiveFrom: dto.effectiveFrom,
        note: dto.note ?? null,
        items: dto.items.map((i) => ({
          grade: i.grade,
          payType: i.payType,
          role: i.role,
          amount: i.amount,
          amountAfter: i.amountAfter ?? null,
          tierLimit: i.tierLimit ?? null,
        })),
      });
      const saved = await manager.save(table);
      await this.audit.record(manager, {
        entity: 'rate_table',
        entityId: saved.id,
        action: 'create',
        before: null,
        after: saved,
        actor,
      });
      return saved;
    });
  }

  findAll(): Promise<RateTable[]> {
    return this.repo.find({ relations: { items: true }, order: { effectiveFrom: 'DESC' } });
  }

  async findOne(id: number): Promise<RateTable> {
    const found = await this.repo.findOne({ where: { id }, relations: { items: true } });
    if (!found) throw new NotFoundDomainException('rate_table', id);
    return found;
  }

  /** 날짜에 적용되는 버전(effective_from <= date 중 최신). 없으면 422 */
  async findEffective(date: string, manager?: EntityManager): Promise<RateTable> {
    const repo = manager ? manager.getRepository(RateTable) : this.repo;
    const tables = await repo.find({ relations: { items: true } });
    const found = this.calc.findRateTable(tables, date);
    if (!found) throw new RateTableNotFoundException(date);
    return found;
  }
}
