import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { DuplicateException, NotFoundDomainException } from '../common/exceptions';
import { CreateInstructorDto } from './instructor.dto';
import { Instructor } from './instructor.entity';

@Injectable()
export class InstructorsService {
  constructor(
    @InjectRepository(Instructor) private readonly repo: Repository<Instructor>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateInstructorDto, actor: string): Promise<Instructor> {
    return this.dataSource.transaction(async (manager) => {
      const exists = await manager.existsBy(Instructor, { name: dto.name });
      if (exists) throw new DuplicateException(`instructor '${dto.name}' already exists`);
      const saved = await manager.save(
        manager.create(Instructor, {
          name: dto.name,
          grade: dto.grade ?? null,
          regionGroup: dto.regionGroup ?? null,
        }),
      );
      await this.audit.record(manager, {
        entity: 'instructor',
        entityId: saved.id,
        action: 'create',
        before: null,
        after: saved,
        actor,
      });
      return saved;
    });
  }

  async findOne(id: number): Promise<Instructor> {
    const found = await this.repo.findOneBy({ id });
    if (!found) throw new NotFoundDomainException('instructor', id);
    return found;
  }
}
