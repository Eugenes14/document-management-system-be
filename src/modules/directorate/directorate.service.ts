import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { CreateDirectorateDto } from './dto/create-directorate.dto';
import { UpdateDirectorateDto } from './dto/update-directorate.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Directorate } from './entities/directorate.entity';
import { Not, Repository } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { ListDirectoratesQueryDto } from './dto/list-directorates-query.dto';
import { applySearchAndSort } from '../../database/base.repository.util';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import {
  Paginated,
  paginateQueryBuilder,
} from '../../common/utils/pagination.util';
import { UserContext } from '../documents/user-context';
import { RequestContext } from '../documents/document-access.service';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface DirectorateResponse {
  id: string;
  code: string;
  name: string;
  description: string | null;
  createdAt: string;
}

@Injectable()
export class DirectorateService {
  constructor(
    @InjectRepository(Directorate)
    private readonly repository: Repository<Directorate>,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async create(
    dto: CreateDirectorateDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<DirectorateResponse> {
    const existing = await this.repository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new AppException(
        'That directorate name is already in use.',
        HttpStatus.CONFLICT,
        'DIRECTORATE_NAME_TAKEN',
      );
    }

    const directorate = await this.repository.save(this.repository.create(dto));

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'create',
      action: ACTIVITY_ACTION.directorateCreated,
      target: `: ${directorate.name}`,
      targetId: directorate.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: {
        directorateId: directorate.id,
        code: directorate.code,
        name: directorate.name,
      },
    });

    return this.toResponse(directorate);
  }

  async findAll(
    query: ListDirectoratesQueryDto,
  ): Promise<Paginated<DirectorateResponse>> {
    let qb = this.repository.createQueryBuilder('directorate');

    qb = applySearchAndSort(qb, {
      alias: 'directorate',
      search: query.search,
      searchColumns: ['name', 'description', 'code'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      sortableColumns: SORTABLE_COLUMNS.directorate,
      defaultSortColumn: 'name',
    });

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      ...result,
      items: result.items.map((directorate) => this.toResponse(directorate)),
    };
  }

  async findByIdOrThrow(id: string): Promise<Directorate> {
    const directorate = await this.repository.findOne({
      where: { id },
    });

    if (!directorate) throw new NotFoundException('Directorate not found.');

    return directorate;
  }

  async findAllDirectorate(): Promise<DirectorateResponse[]> {
    const directorates = await this.repository
      .createQueryBuilder('directorate')
      .orderBy('directorate.name', 'ASC')
      .getMany();

    return directorates.map((directorate) => this.toResponse(directorate));
  }

  async update(
    id: string,
    dto: UpdateDirectorateDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<DirectorateResponse> {
    const directorate = await this.findByIdOrThrow(id);

    if (dto.name !== undefined && dto.name !== directorate.name) {
      const taken = await this.repository.exists({
        where: { name: dto.name, id: Not(id) },
      });
      if (taken) {
        throw new AppException(
          'That directorate name is already in use.',
          HttpStatus.CONFLICT,
          'DIRECTORATE_NAME_TAKEN',
        );
      }
    }

    if (dto.code !== undefined && dto.code !== directorate.code) {
      const taken = await this.repository.exists({
        where: { code: dto.code, id: Not(id) },
      });
      if (taken) {
        throw new AppException(
          'That directorate code is already in use.',
          HttpStatus.CONFLICT,
          'DIRECTORATE_CODE_TAKEN',
        );
      }
    }

    if (dto.code !== undefined) directorate.code = dto.code;
    if (dto.name !== undefined) directorate.name = dto.name;
    if (dto.description !== undefined)
      directorate.description = dto.description;

    const saved = await this.repository.save(directorate);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'update',
      action: ACTIVITY_ACTION.directorateUpdated,
      target: `: ${saved.description}`,
      targetId: saved.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: {
        directorateId: directorate.id,
        code: directorate.code,
        name: directorate.name,
      },
    });

    return this.toResponse(saved);
  }

  async remove(
    id: string,
    actor: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const directorate = await this.findByIdOrThrow(id);
    await this.repository.softRemove(directorate);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'delete',
      action: ACTIVITY_ACTION.directorateDeleted,
      target: `: ${directorate.name}`,
      targetId: directorate.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
    });
  }

  toResponse(directorate: Directorate): DirectorateResponse {
    return {
      id: directorate.id,
      code: directorate.code,
      name: directorate.name,
      description: directorate.description ?? null,
      createdAt: directorate.createdAt.toISOString(),
    };
  }
}
