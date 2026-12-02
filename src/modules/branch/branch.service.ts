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
import { CreateBranchDto } from './dto/create-branch.dto';
import { ListBranchesQueryDto } from './dto/list-branches-query.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';
import { Branch } from './entities/branch.entity';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface BranchResponse {
  id: string;
  code: string;
  name: string;
  address: string | null;
  description: string | null;
  createdAt: string;
}

@Injectable()
export class BranchService {
  constructor(
    @InjectRepository(Branch)
    private readonly repository: Repository<Branch>,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async create(
    dto: CreateBranchDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<BranchResponse> {
    await this.assertCodeFree(dto.code);

    const branch = await this.repository.save(
      this.repository.create({
        code: dto.code,
        name: dto.name,
        address: dto.address ?? null,
        description: dto.description ?? null,
      }),
    );

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'create',
      action: ACTIVITY_ACTION.branchCreated,
      target: `: ${branch.name}`,
      targetId: branch.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { code: branch.code, name: branch.name },
    });

    return this.toResponse(branch);
  }

  async findAll(
    query: ListBranchesQueryDto,
  ): Promise<Paginated<BranchResponse>> {
    let qb = this.repository.createQueryBuilder('branch');

    qb = applySearchAndSort(qb, {
      alias: 'branch',
      search: query.search,
      searchColumns: ['code', 'name', 'address', 'description'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      sortableColumns: SORTABLE_COLUMNS.branches,
      defaultSortColumn: 'name',
    });

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      ...result,
      items: result.items.map((branch) => this.toResponse(branch)),
    };
  }

  async findAllOptions(): Promise<BranchResponse[]> {
    const branches = await this.repository.find({
      order: { name: 'ASC' },
    });

    return branches.map((branch) => this.toResponse(branch));
  }

  async findByIdOrThrow(id: string): Promise<Branch> {
    const branch = await this.repository.findOne({ where: { id } });

    if (!branch) throw new NotFoundException('Counter party not found.');

    return branch;
  }

  async update(
    id: string,
    dto: UpdateBranchDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<BranchResponse> {
    const branch = await this.findByIdOrThrow(id);

    if (dto.code !== undefined && dto.code !== branch.code) {
      await this.assertCodeFree(dto.code, id);
    }

    if (dto.code !== undefined) branch.code = dto.code;
    if (dto.name !== undefined) branch.name = dto.name;
    if (dto.address !== undefined) branch.address = dto.address;
    if (dto.description !== undefined) branch.description = dto.description;

    const saved = await this.repository.save(branch);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'update',
      action: ACTIVITY_ACTION.branchUpdated,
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
    const branch = await this.findByIdOrThrow(id);

    // The tables live in a named schema that is not on the search_path.
    const schema = this.repository.metadata.schema ?? 'default';
    const inUse = await this.repository.manager.query<unknown[]>(
      `SELECT 1 FROM "${schema}".documents WHERE branch_id = $1 AND deleted_at IS NULL LIMIT 1`,
      [id],
    );

    if (inUse.length > 0) {
      throw new AppException(
        'This branch is still used by one or more documents.',
        HttpStatus.CONFLICT,
        'BRANCH_IN_USE',
      );
    }

    await this.repository.softRemove(branch);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'delete',
      action: ACTIVITY_ACTION.branchDeleted,
      target: `: ${branch.name}`,
      targetId: branch.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
    });
  }

  toResponse(branch: Branch): BranchResponse {
    return {
      id: branch.id,
      code: branch.code,
      name: branch.name,
      address: branch.address ?? null,
      description: branch.description ?? null,
      createdAt: branch.createdAt.toISOString(),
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
        'That branch code is already in use.',
        HttpStatus.CONFLICT,
        'BRANCH_CODE_TAKEN',
      );
    }
  }
}
