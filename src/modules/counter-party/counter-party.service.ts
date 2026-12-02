import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import { AppException } from '../../common/exceptions/app.exception';
import {
  Paginated,
  paginateQueryBuilder,
} from '../../common/utils/pagination.util';
import { applySearchAndSort } from '../../database/base.repository.util';
import { RequestContext } from '../documents/document-access.service';
import { UserContext } from '../documents/user-context';
import { CreateCounterPartyDto } from './dto/create-counter-party.dto';
import { ListCounterPartiesQueryDto } from './dto/list-counter-parties-query.dto';
import { UpdateCounterPartyDto } from './dto/update-counter-party.dto';
import { CounterParty } from './entities/counter-party.entity';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface CounterPartyResponse {
  id: string;
  code: string;
  name: string;
  description: string | null;
  createdAt: string;
}

@Injectable()
export class CounterPartyService {
  constructor(
    @InjectRepository(CounterParty)
    private readonly repository: Repository<CounterParty>,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async create(
    dto: CreateCounterPartyDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<CounterPartyResponse> {
    await this.assertCodeFree(dto.code);

    const counterParty = await this.repository.save(
      this.repository.create({
        code: dto.code,
        name: dto.name,
        description: dto.description ?? null,
      }),
    );

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'create',
      action: ACTIVITY_ACTION.counterPartyCreated,
      target: `: ${counterParty.name}`,
      targetId: counterParty.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { code: counterParty.code, name: counterParty.name },
    });

    return this.toResponse(counterParty);
  }

  async findAll(
    query: ListCounterPartiesQueryDto,
  ): Promise<Paginated<CounterPartyResponse>> {
    let qb = this.repository.createQueryBuilder('counterParty');

    qb = applySearchAndSort(qb, {
      alias: 'counterParty',
      search: query.search,
      searchColumns: ['code', 'name', 'description'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      sortableColumns: SORTABLE_COLUMNS.counterParties,
      defaultSortColumn: 'name',
    });

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      ...result,
      items: result.items.map((counterParty) => this.toResponse(counterParty)),
    };
  }

  async findAllOptions(): Promise<CounterPartyResponse[]> {
    const counterParties = await this.repository.find({
      order: { name: 'ASC' },
    });

    return counterParties.map((counterParty) => this.toResponse(counterParty));
  }

  async findByIdOrThrow(id: string): Promise<CounterParty> {
    const counterParty = await this.repository.findOne({ where: { id } });

    if (!counterParty) throw new NotFoundException('Counter party not found.');

    return counterParty;
  }

  async update(
    id: string,
    dto: UpdateCounterPartyDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<CounterPartyResponse> {
    const counterParty = await this.findByIdOrThrow(id);

    if (dto.code !== undefined && dto.code !== counterParty.code) {
      await this.assertCodeFree(dto.code, id);
    }

    if (dto.code !== undefined) counterParty.code = dto.code;
    if (dto.name !== undefined) counterParty.name = dto.name;
    if (dto.description !== undefined)
      counterParty.description = dto.description;

    const saved = await this.repository.save(counterParty);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'update',
      action: ACTIVITY_ACTION.counterPartyUpdated,
      target: `: ${saved.name}`,
      targetId: saved.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { code: saved.code, name: saved.name },
    });

    return this.toResponse(saved);
  }

  async remove(
    id: string,
    actor: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const counterParty = await this.findByIdOrThrow(id);

    // The tables live in a named schema that is not on the search_path.
    const schema = this.repository.metadata.schema ?? 'default';
    const inUse = await this.repository.manager.query<unknown[]>(
      `SELECT 1 FROM "${schema}".documents WHERE counter_party_id = $1 AND deleted_at IS NULL LIMIT 1`,
      [id],
    );

    if (inUse.length > 0) {
      throw new AppException(
        'This counter party is still used by one or more documents.',
        HttpStatus.CONFLICT,
        'COUNTER_PARTY_IN_USE',
      );
    }

    await this.repository.softRemove(counterParty);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'delete',
      action: ACTIVITY_ACTION.counterPartyDeleted,
      target: `: ${counterParty.name}`,
      targetId: counterParty.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
    });
  }

  toResponse(counterParty: CounterParty): CounterPartyResponse {
    return {
      id: counterParty.id,
      code: counterParty.code,
      name: counterParty.name,
      description: counterParty.description ?? null,
      createdAt: counterParty.createdAt.toISOString(),
    };
  }

  private async assertCodeFree(code: string, exceptId?: string): Promise<void> {
    const taken = await this.repository.exists({
      where: {
        code,
        deletedAt: IsNull(),
        ...(exceptId ? { id: Not(exceptId) } : {}),
      },
    });

    if (taken) {
      throw new AppException(
        'That counter party code is already in use.',
        HttpStatus.CONFLICT,
        'COUNTER_PARTY_CODE_TAKEN',
      );
    }
  }
}
