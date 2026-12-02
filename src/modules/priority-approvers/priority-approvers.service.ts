import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import {
  type Paginated,
  paginateQueryBuilder,
  resolveSort,
} from '../../common/utils/pagination.util';
import type { RequestContext } from '../documents/document-access.service';
import type { UserContext } from '../documents/user-context';
import { User } from '../users/entities/user.entity';
import { CreatePriorityApproverDto } from './dto/create-priority-approver.dto';
import { ListPriorityApproversQueryDto } from './dto/list-priority-approvers-query.dto';
import { ReorderPriorityApproversDto } from './dto/reorder-priority-approvers.dto';
import { UpdatePriorityApproverDto } from './dto/update-priority-approver.dto';
import { PriorityApprover } from './entities/priority-approver.entity';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface PriorityApproverResponse {
  id: string;
  userId: string;
  sequence: number;
  description: string;
  status: 'active' | 'inactive';
  user: {
    id: string;
    username: string;
    displayName: string;
    email: string;
    status: string;
  } | null;
  createdAt: string;
}

@Injectable()
export class PriorityApproversService {
  constructor(
    @InjectRepository(PriorityApprover)
    private readonly repository: Repository<PriorityApprover>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async findAll(
    query: ListPriorityApproversQueryDto,
  ): Promise<Paginated<PriorityApproverResponse>> {
    const qb = this.repository
      .createQueryBuilder('approver')
      .leftJoinAndSelect('approver.user', 'user');

    if (query.search) {
      qb.andWhere(
        '(user.display_name ILIKE :search OR user.username ILIKE :search OR user.email ILIKE :search OR approver.description ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }
    if (query.status) {
      qb.andWhere('approver.status = :status', { status: query.status });
    }

    const { column, order } = resolveSort(
      query.sortBy,
      query.sortOrder ?? 'ASC',
      SORTABLE_COLUMNS.priorityApprovers,
      'sequence',
    );
    qb.orderBy(`approver.${column}`, order);

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      ...result,
      items: result.items.map((approver) => this.toResponse(approver)),
    };
  }

  async findByIdOrThrow(id: string): Promise<PriorityApprover> {
    const approver = await this.repository.findOne({
      where: { id },
      relations: { user: true },
    });
    if (!approver) throw new NotFoundException('Priority approver not found.');
    return approver;
  }

  async create(
    dto: CreatePriorityApproverDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<PriorityApproverResponse> {
    const user = await this.assertApproverUser(dto.userId);

    const sequence = dto.sequence ?? (await this.nextSequence());
    await this.assertSequenceAvailable(sequence);

    const saved = await this.repository.save(
      this.repository.create({
        userId: user.id,
        sequence,
        description: dto.description ?? '',
        status: dto.status ?? 'active',
      }),
    );
    saved.user = user;

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'create',
      action: ACTIVITY_ACTION.priorityApproverCreated,
      target: `: ${user.displayName} (seq ${saved.sequence})`,
      targetId: saved.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { userId: user.id, sequence: saved.sequence },
    });

    return this.toResponse(saved);
  }

  async update(
    id: string,
    dto: UpdatePriorityApproverDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<PriorityApproverResponse> {
    const approver = await this.findByIdOrThrow(id);

    if (dto.userId !== undefined && dto.userId !== approver.userId) {
      approver.user = await this.assertApproverUser(dto.userId, approver.id);
      approver.userId = dto.userId;
    }
    if (dto.sequence !== undefined && dto.sequence !== approver.sequence) {
      await this.assertSequenceAvailable(dto.sequence, approver.id);
      approver.sequence = dto.sequence;
    }
    if (dto.description !== undefined) approver.description = dto.description;
    if (dto.status !== undefined) approver.status = dto.status;

    const saved = await this.repository.save(approver);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'update',
      action: ACTIVITY_ACTION.priorityApproverUpdated,
      target: `: ${saved.user?.displayName ?? saved.userId} (seq ${saved.sequence})`,
      targetId: saved.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: {
        userId: saved.userId,
        sequence: saved.sequence,
        status: saved.status,
      },
    });

    return this.toResponse(saved);
  }

  /**
   * Rewrites every sequence in one transaction. The rows are first parked on
   * negative numbers, because walking straight to 1..n would trip the partial
   * unique index on `sequence` halfway through a swap.
   */
  async reorder(
    dto: ReorderPriorityApproversDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<PriorityApproverResponse[]> {
    const existing = await this.repository.find({ select: { id: true } });
    const known = new Set(existing.map((row) => row.id));

    if (
      dto.ids.length !== known.size ||
      dto.ids.some((approverId) => !known.has(approverId))
    ) {
      throw new AppException(
        'The new order must list every priority approver exactly once.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'REORDER_MISMATCH',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(PriorityApprover);
      for (const [index, approverId] of dto.ids.entries()) {
        await repository.update(approverId, { sequence: -(index + 1) });
      }
      for (const [index, approverId] of dto.ids.entries()) {
        await repository.update(approverId, { sequence: index + 1 });
      }
    });

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'update',
      action: ACTIVITY_ACTION.priorityApproversReordered,
      target: `: ${dto.ids.length} approvers`,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { ids: dto.ids },
    });

    const rows = await this.repository.find({
      relations: { user: true },
      order: { sequence: 'ASC' },
    });
    return rows.map((row) => this.toResponse(row));
  }

  async remove(
    id: string,
    actor: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const approver = await this.findByIdOrThrow(id);
    await this.repository.softRemove(approver);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'delete',
      action: ACTIVITY_ACTION.priorityApproverDeleted,
      target: `: ${approver.user?.displayName ?? approver.userId}`,
      targetId: approver.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
    });
  }

  toResponse(approver: PriorityApprover): PriorityApproverResponse {
    return {
      id: approver.id,
      userId: approver.userId,
      sequence: approver.sequence,
      description: approver.description ?? '',
      status: approver.status,
      user: approver.user
        ? {
            id: approver.user.id,
            username: approver.user.username,
            displayName: approver.user.displayName,
            email: approver.user.email,
            status: approver.user.status,
          }
        : null,
      createdAt: approver.createdAt.toISOString(),
    };
  }

  private async assertApproverUser(
    userId: string,
    excludeApproverId?: string,
  ): Promise<User> {
    const user = await this.users.findOne({ where: { id: userId } });

    if (!user || user.status !== 'active') {
      throw new AppException(
        'The selected user does not exist or is not active.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'USER_NOT_FOUND',
      );
    }

    const duplicate = await this.repository.findOne({
      where: excludeApproverId
        ? { userId, id: Not(excludeApproverId) }
        : { userId },
    });
    if (duplicate) {
      throw new AppException(
        'That user is already a priority approver.',
        HttpStatus.CONFLICT,
        'APPROVER_ALREADY_EXISTS',
      );
    }

    return user;
  }

  private async assertSequenceAvailable(
    sequence: number,
    excludeApproverId?: string,
  ): Promise<void> {
    const taken = await this.repository.findOne({
      where: excludeApproverId
        ? { sequence, id: Not(excludeApproverId) }
        : { sequence },
    });
    if (taken) {
      throw new AppException(
        `Sequence ${sequence} is already used by another approver.`,
        HttpStatus.CONFLICT,
        'SEQUENCE_TAKEN',
      );
    }
  }

  private async nextSequence(): Promise<number> {
    const raw = await this.repository
      .createQueryBuilder('approver')
      .select('MAX(approver.sequence)', 'max')
      .getRawOne<{ max: number | null }>();
    return Number(raw?.max ?? 0) + 1;
  }
}
