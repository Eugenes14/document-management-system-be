import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { CreateDivisionDto } from './dto/create-division.dto';
import { UpdateDivisionDto } from './dto/update-division.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Division } from './entities/division.entity';
import { Repository } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { ListDivisionsQueryDto } from './dto/list-divisions-query.dto';
import { applySearchAndSort } from '../../database/base.repository.util';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import {
  Paginated,
  paginateQueryBuilder,
} from '../../common/utils/pagination.util';
import { Directorate } from '../directorate/entities/directorate.entity';
import { UserContext } from '../documents/user-context';
import { RequestContext } from '../documents/document-access.service';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface DivisionResponse {
  id: string;
  directorate_id: string;
  code: string;
  name: string;
  description: string | null;
  directorate: Directorate;
  createdAt: string;
}

@Injectable()
export class DivisionService {
  constructor(
    @InjectRepository(Division)
    private readonly repository: Repository<Division>,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async create(
    dto: CreateDivisionDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<DivisionResponse> {
    const exist = await this.repository.findOne({
      where: { name: dto.name },
    });

    if (exist) {
      throw new AppException(
        'That division name is already in use.',
        HttpStatus.CONFLICT,
        'DIVISION_NAME_TAKEN',
      );
    }

    const division = await this.repository.save(this.repository.create(dto));

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'create',
      action: ACTIVITY_ACTION.divisionCreated,
      target: `: ${division.name}`,
      targetId: division.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: {
        divisionId: division.id,
        code: division.code,
        name: division.name,
        directorate_id: division.directorate_id,
      },
    });

    return this.toResponse(division);
  }

  async findAll(
    query: ListDivisionsQueryDto,
  ): Promise<Paginated<DivisionResponse>> {
    let qb = this.repository
      .createQueryBuilder('division')
      .leftJoinAndSelect('division.directorate', 'directorate');

    qb = applySearchAndSort(qb, {
      alias: 'division',
      search: query.search,
      searchColumns: ['name', 'description', 'code'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      sortableColumns: SORTABLE_COLUMNS.divisions,
      defaultSortColumn: 'name',
    });

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      ...result,
      items: result.items.map((division) => this.toResponse(division)),
    };
  }

  async findByIdOrThrow(id: string): Promise<Division> {
    const division = await this.repository.findOne({
      where: { id },
      relations: { directorate: true },
    });

    if (!division) {
      throw new NotFoundException('Division not found.');
    }

    return division;
  }

  async findAllDivision(): Promise<DivisionResponse[]> {
    const divisions = await this.repository
      .createQueryBuilder('division')
      .orderBy('division.name', 'ASC')
      .getMany();

    return divisions.map((division) => this.toResponse(division));
  }

  async update(
    id: string,
    dto: UpdateDivisionDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<DivisionResponse> {
    const division = await this.findByIdOrThrow(id);

    if (dto.directorate_id !== undefined)
      division.directorate_id = dto.directorate_id;
    if (dto.code !== undefined) division.code = dto.code;
    if (dto.name !== undefined) division.name = dto.name;
    if (dto.description !== undefined) division.description = dto.description;

    const saved = await this.repository.save(division);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'update',
      action: ACTIVITY_ACTION.divisionUpdated,
      target: `: ${saved.name}`,
      targetId: saved.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: {
        divisionId: saved.id,
        code: saved.code,
        name: saved.name,
        directorate_id: saved.directorate_id,
      },
    });

    return this.toResponse(saved);
  }

  async remove(
    id: string,
    actor: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const division = await this.findByIdOrThrow(id);

    await this.repository.softRemove(division);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'delete',
      action: ACTIVITY_ACTION.divisionDeleted,
      target: `: ${division.name}`,
      targetId: division.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
    });
  }

  toResponse(division: Division): DivisionResponse {
    return {
      id: division.id,
      directorate_id: division.directorate_id,
      code: division.code,
      name: division.name,
      directorate: division.directorate,
      description: division.description ?? null,
      createdAt: division.createdAt.toISOString(),
    };
  }
}
