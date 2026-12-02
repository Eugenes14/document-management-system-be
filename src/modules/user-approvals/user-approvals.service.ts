import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  In,
  type EntityManager,
  type SelectQueryBuilder,
  Repository,
} from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { ROLES } from '../../common/constants/role.constants';
import { AppException } from '../../common/exceptions/app.exception';
import {
  type Paginated,
  paginateQueryBuilder,
  resolveSort,
} from '../../common/utils/pagination.util';
import type { RequestContext } from '../documents/document-access.service';
import type { UserContext } from '../documents/user-context';
import { PriorityApprover } from '../priority-approvers/entities/priority-approver.entity';
import { User } from '../users/entities/user.entity';
import type { ListUserApprovalsQueryDto } from './dto/list-user-approvals-query.dto';
import {
  APPROVAL_REQUEST_STATUS,
  type ApprovalRequestStatus,
  UserApprovalRequest,
} from './entities/user-approval-request.entity';
import {
  APPROVAL_STEP_STATUS,
  APPROVER_TYPE,
  type ApprovalStepStatus,
  type ApproverType,
  UserApprovalStep,
} from './entities/user-approval-step.entity';
import { UserApprovalMailer } from './user-approval.mailer';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

/** Who is asking, reduced to what the approval rules look at. */
export interface ApproverIdentity {
  id: string;
  roleCodes: string[];
  divisionId: string | null;
}

export interface ApprovalAccess {
  /** Shows the approval menu. True for any of the three reasons below. */
  canApprove: boolean;
  asDivisionHead: boolean;
  asPriorityApprover: boolean;
}

export interface ApprovalSummary {
  id: string;
  status: ApprovalRequestStatus;
  currentStep: number;
  totalSteps: number;
}

interface PersonRef {
  id: string;
  username: string;
  displayName: string;
  email: string;
}

export interface ApprovalStepResponse {
  id: string;
  stepOrder: number;
  approverType: ApproverType;
  status: ApprovalStepStatus;
  division: { id: string; code: string; name: string } | null;
  approverUser: PersonRef | null;
  /** For a division-head step: the heads of that division right now, any of whom may decide. */
  candidates: PersonRef[];
  actedBy: PersonRef | null;
  actedAt: string | null;
  note: string | null;
}

export interface ApprovalRequestResponse {
  id: string;
  status: ApprovalRequestStatus;
  currentStep: number;
  totalSteps: number;
  createdAt: string;
  completedAt: string | null;
  user:
    | (PersonRef & {
        status: string;
        division: { id: string; code: string; name: string } | null;
        directorate: { id: string; code: string; name: string } | null;
      })
    | null;
  requestedBy: PersonRef | null;
  /** The step waiting for a decision, when the request is still open. */
  pendingStep: ApprovalStepResponse | null;
  /** True when the caller may approve or reject right now. */
  canAct: boolean;
}

export interface ApprovalRequestDetail extends ApprovalRequestResponse {
  steps: ApprovalStepResponse[];
}

export interface StartApprovalResult {
  requestId: string;
  totalSteps: number;
}

type DecisionOutcome =
  | { kind: 'advanced'; requestId: string }
  | { kind: 'approved'; requestId: string }
  | { kind: 'rejected'; requestId: string };

const LOCKED_USER_STATUSES = ['pending_approval', 'rejected'];

/**
 * The department-head approval chain (division head first, then every
 * priority approver in `sequence` order).
 *
 * The chain is snapshotted when a request opens: editing the priority list
 * later only affects requests opened after that. The division-head step is
 * the exception by design — it names the division, not a person, so a head
 * who joins or leaves the division mid-flight is handled for free.
 */
@Injectable()
export class UserApprovalsService {
  constructor(
    @InjectRepository(UserApprovalRequest)
    private readonly requests: Repository<UserApprovalRequest>,
    @InjectRepository(UserApprovalStep)
    private readonly steps: Repository<UserApprovalStep>,
    @InjectRepository(PriorityApprover)
    private readonly priorityApprovers: Repository<PriorityApprover>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly activityLogService: ActivityLogService,
    private readonly mailer: UserApprovalMailer,
  ) {}

  static isLockedStatus(status: string): boolean {
    return LOCKED_USER_STATUSES.includes(status);
  }

  // ─── Access ────────────────────────────────────────────────────────────

  async getAccess(identity: ApproverIdentity): Promise<ApprovalAccess> {
    const asDivisionHead = this.isDivisionHead(identity);

    const asPriorityApprover = await this.priorityApprovers.exists({
      where: { userId: identity.id, status: 'active' },
    });

    // Someone removed from the priority list after a request was snapshotted
    // still owns that step; without this they would lose the menu and the
    // request would be stuck with nobody able to see it.
    const ownsOpenStep =
      asDivisionHead || asPriorityApprover
        ? true
        : await this.steps.exists({
            where: {
              approverUserId: identity.id,
              status: APPROVAL_STEP_STATUS.PENDING,
            },
          });

    return {
      canApprove: asDivisionHead || asPriorityApprover || ownsOpenStep,
      asDivisionHead,
      asPriorityApprover,
    };
  }

  // ─── Opening a request ─────────────────────────────────────────────────

  /**
   * Opens a new chain for `user` inside the caller's transaction and puts the
   * account into `pending_approval`. Any chain still running for the user is
   * cancelled first — only the newest request ever counts.
   *
   * Emails are the caller's job, after commit: see `notifyCurrentStep`.
   */
  async startForUser(
    manager: EntityManager,
    user: Pick<User, 'id' | 'divisionId' | 'username'>,
    requestedBy: { id: string; username: string },
  ): Promise<StartApprovalResult> {
    if (!user.divisionId) {
      throw new AppException(
        'A department head must be assigned to a division.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'DIVISION_REQUIRED',
      );
    }

    await this.cancelPending(manager, user.id);

    const divisionHeads = await this.findDivisionHeads(
      user.divisionId,
      manager,
      user.id,
    );
    if (divisionHeads.length === 0) {
      throw new AppException(
        'This division has no active division head to approve a new department head. Assign one first.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'DIVISION_HEAD_NOT_FOUND',
      );
    }

    const owners = await manager
      .getRepository(PriorityApprover)
      .createQueryBuilder('approver')
      .innerJoin('approver.user', 'owner')
      .where('approver.status = :active', { active: 'active' })
      .andWhere('owner.status = :active', { active: 'active' })
      .andWhere('approver.user_id <> :self', { self: user.id })
      .orderBy('approver.sequence', 'ASC')
      .getMany();

    const totalSteps = 1 + owners.length;
    const requestRepository = manager.getRepository(UserApprovalRequest);
    const request = await requestRepository.save(
      requestRepository.create({
        userId: user.id,
        status: APPROVAL_REQUEST_STATUS.PENDING,
        currentStep: 1,
        totalSteps,
        requestedById: requestedBy.id,
      }),
    );

    const stepRepository = manager.getRepository(UserApprovalStep);
    await stepRepository.save([
      stepRepository.create({
        requestId: request.id,
        stepOrder: 1,
        approverType: APPROVER_TYPE.DIVISION_HEAD,
        divisionId: user.divisionId,
        approverUserId: null,
        status: APPROVAL_STEP_STATUS.PENDING,
      }),
      ...owners.map((owner, index) =>
        stepRepository.create({
          requestId: request.id,
          stepOrder: index + 2,
          approverType: APPROVER_TYPE.PRIORITY_APPROVER,
          divisionId: null,
          approverUserId: owner.userId,
          status: APPROVAL_STEP_STATUS.WAITING,
        }),
      ),
    ]);

    await manager
      .getRepository(User)
      .update(user.id, { status: 'pending_approval' });

    await this.activityLogService.log(
      {
        actor: requestedBy.username,
        actorId: requestedBy.id,
        type: 'create',
        action: ACTIVITY_ACTION.userApprovalOpened,
        target: `: ${user.username}`,
        targetId: request.id,
        metadata: { userId: user.id, totalSteps },
      },
      manager,
    );

    return { requestId: request.id, totalSteps };
  }

  /** Cancels whatever chain is still running for the user; a no-op when none is. */
  async cancelPending(manager: EntityManager, userId: string): Promise<void> {
    const open = await manager.getRepository(UserApprovalRequest).find({
      where: { userId, status: APPROVAL_REQUEST_STATUS.PENDING },
      select: { id: true },
    });
    if (open.length === 0) return;

    const ids = open.map((request) => request.id);
    await manager
      .getRepository(UserApprovalRequest)
      .update(
        { id: In(ids) },
        { status: APPROVAL_REQUEST_STATUS.CANCELLED, completedAt: new Date() },
      );
    await manager.getRepository(UserApprovalStep).update(
      {
        requestId: In(ids),
        status: In([
          APPROVAL_STEP_STATUS.PENDING,
          APPROVAL_STEP_STATUS.WAITING,
        ]),
      },
      { status: APPROVAL_STEP_STATUS.SKIPPED },
    );
  }

  // ─── Deciding ──────────────────────────────────────────────────────────

  approve(
    id: string,
    actor: UserContext,
    note: string | undefined,
    request: RequestContext,
  ): Promise<ApprovalRequestDetail> {
    return this.decide(id, actor, 'approve', note ?? null, request);
  }

  reject(
    id: string,
    actor: UserContext,
    note: string,
    request: RequestContext,
  ): Promise<ApprovalRequestDetail> {
    return this.decide(id, actor, 'reject', note, request);
  }

  /**
   * One decision on the pending step. The request row is locked `FOR UPDATE`
   * for the whole transaction, so two heads of the same division clicking at
   * once cannot both approve step 1 — the second one finds it already moved
   * on and gets `NOT_CURRENT_APPROVER` or `REQUEST_NOT_PENDING`.
   */
  private async decide(
    id: string,
    actor: UserContext,
    decision: 'approve' | 'reject',
    note: string | null,
    context: RequestContext,
  ): Promise<ApprovalRequestDetail> {
    const outcome = await this.dataSource.transaction(
      async (manager): Promise<DecisionOutcome> => {
        const request = await manager
          .getRepository(UserApprovalRequest)
          .createQueryBuilder('request')
          .setLock('pessimistic_write')
          .where('request.id = :id', { id })
          .getOne();

        if (!request)
          throw new NotFoundException('Approval request not found.');

        if (request.status !== APPROVAL_REQUEST_STATUS.PENDING) {
          throw new AppException(
            'This approval request has already been decided.',
            HttpStatus.CONFLICT,
            'REQUEST_NOT_PENDING',
          );
        }

        const stepRepository = manager.getRepository(UserApprovalStep);
        const steps = await stepRepository.find({
          where: { requestId: request.id },
          order: { stepOrder: 'ASC' },
        });
        const current = steps.find(
          (step) => step.status === APPROVAL_STEP_STATUS.PENDING,
        );

        if (
          !current ||
          actor.id === request.userId ||
          !this.ownsStep(current, this.identityOf(actor))
        ) {
          throw new AppException(
            'It is not your turn to decide this request.',
            HttpStatus.FORBIDDEN,
            'NOT_CURRENT_APPROVER',
          );
        }

        current.status =
          decision === 'approve'
            ? APPROVAL_STEP_STATUS.APPROVED
            : APPROVAL_STEP_STATUS.REJECTED;
        current.actedById = actor.id;
        current.actedAt = new Date();
        current.note = note?.trim() || null;
        await stepRepository.save(current);

        const target = await manager
          .getRepository(User)
          .findOne({ where: { id: request.userId }, withDeleted: true });
        const targetLabel = `: ${target?.username ?? request.userId}`;
        let result: DecisionOutcome;

        if (decision === 'reject') {
          await stepRepository.update(
            { requestId: request.id, status: APPROVAL_STEP_STATUS.WAITING },
            { status: APPROVAL_STEP_STATUS.SKIPPED },
          );
          request.status = APPROVAL_REQUEST_STATUS.REJECTED;
          request.completedAt = new Date();
          await manager.getRepository(UserApprovalRequest).save(request);
          await manager
            .getRepository(User)
            .update(request.userId, { status: 'rejected' });
          result = { kind: 'rejected', requestId: request.id };
        } else {
          const next = steps.find(
            (step) =>
              step.stepOrder > current.stepOrder &&
              step.status === APPROVAL_STEP_STATUS.WAITING,
          );

          if (next) {
            next.status = APPROVAL_STEP_STATUS.PENDING;
            await stepRepository.save(next);
            request.currentStep = next.stepOrder;
            await manager.getRepository(UserApprovalRequest).save(request);
            result = { kind: 'advanced', requestId: request.id };
          } else {
            request.status = APPROVAL_REQUEST_STATUS.APPROVED;
            request.completedAt = new Date();
            await manager.getRepository(UserApprovalRequest).save(request);
            await manager
              .getRepository(User)
              .update(request.userId, { status: 'active' });
            result = { kind: 'approved', requestId: request.id };
          }
        }

        await this.activityLogService.log(
          {
            actor: actor.username,
            actorId: actor.id,
            type: 'update',
            action:
              decision === 'approve'
                ? ACTIVITY_ACTION.userApproved(
                    current.stepOrder,
                    request.totalSteps,
                  )
                : ACTIVITY_ACTION.userRejected(
                    current.stepOrder,
                    request.totalSteps,
                  ),
            target: targetLabel,
            targetId: request.id,
            ipAddress: context.ip,
            userAgent: context.userAgent,
            metadata: {
              userId: request.userId,
              step: current.stepOrder,
              outcome: result.kind,
              note: current.note,
            },
          },
          manager,
        );

        return result;
      },
    );

    if (outcome.kind === 'advanced') {
      this.notifyCurrentStep(outcome.requestId);
    } else {
      void this.mailer.notifyAdminsOfOutcome(outcome.requestId);
    }

    return this.findDetail(outcome.requestId, actor, { skipAccessCheck: true });
  }

  /** Fire-and-forget: emails whoever owns the pending step. Never throws. */
  notifyCurrentStep(requestId: string): void {
    void this.mailer.notifyCurrentApprovers(requestId);
  }

  // ─── Reading ───────────────────────────────────────────────────────────

  async listForApprover(
    actor: UserContext,
    query: ListUserApprovalsQueryDto,
  ): Promise<Paginated<ApprovalRequestResponse>> {
    const identity = this.identityOf(actor);
    const qb = this.baseListQuery();

    if (query.scope === 'history') {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM ${this.stepsTable()} acted WHERE acted.request_id = request.id AND acted.acted_by_id = :me)`,
        { me: identity.id },
      );
    } else {
      this.whereAwaiting(qb, identity);
    }

    if (query.search) {
      qb.andWhere(
        new Brackets((where) => {
          where
            .where('target.display_name ILIKE :search')
            .orWhere('target.username ILIKE :search')
            .orWhere('target.email ILIKE :search');
        }),
        { search: `%${query.search}%` },
      );
    }

    const { column, order } = resolveSort(
      query.sortBy,
      query.sortOrder ?? 'DESC',
      SORTABLE_COLUMNS.userApprovals,
      query.scope === 'history' ? 'updatedAt' : 'createdAt',
    );
    qb.orderBy(`request.${column}`, order);

    const page = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    const items = await this.toResponses(page.items, identity);
    return { ...page, items };
  }

  async pendingCount(actor: UserContext): Promise<{ count: number }> {
    const qb = this.requests.createQueryBuilder('request');
    this.whereAwaiting(qb, this.identityOf(actor));
    return { count: await qb.getCount() };
  }

  async findDetail(
    id: string,
    actor: UserContext,
    options: { skipAccessCheck?: boolean } = {},
  ): Promise<ApprovalRequestDetail> {
    const request = await this.baseListQuery()
      .where('request.id = :id', { id })
      .getOne();
    if (!request) throw new NotFoundException('Approval request not found.');

    const identity = this.identityOf(actor);
    const steps = await this.loadSteps(request.id);

    if (
      !options.skipAccessCheck &&
      !actor.roleCodes.includes(ROLES.SUPER_ADMIN)
    ) {
      const involved = steps.some(
        (step) =>
          step.actedById === identity.id || this.ownsStep(step, identity),
      );
      if (!involved) {
        throw new AppException(
          'You are not an approver on this request.',
          HttpStatus.FORBIDDEN,
          'FORBIDDEN',
        );
      }
    }

    return this.toDetail(request, steps, identity);
  }

  /** The newest request for a user, for the admin's user detail view. */
  async findLatestForUser(
    userId: string,
    actor: UserContext,
  ): Promise<ApprovalRequestDetail | null> {
    const latest = await this.requests.findOne({
      where: { userId },
      order: { createdAt: 'DESC' },
      select: { id: true },
    });
    if (!latest) return null;
    return this.findDetail(latest.id, actor, { skipAccessCheck: true });
  }

  /** Newest request per user, keyed by user id — one query for a whole page of users. */
  async summariesForUsers(
    userIds: string[],
  ): Promise<Map<string, ApprovalSummary>> {
    const result = new Map<string, ApprovalSummary>();
    if (userIds.length === 0) return result;

    const rows = await this.requests.find({
      where: { userId: In(userIds) },
      order: { createdAt: 'DESC' },
      select: {
        id: true,
        userId: true,
        status: true,
        currentStep: true,
        totalSteps: true,
        createdAt: true,
      },
    });

    for (const row of rows) {
      if (result.has(row.userId)) continue;
      result.set(row.userId, {
        id: row.id,
        status: row.status,
        currentStep: row.currentStep,
        totalSteps: row.totalSteps,
      });
    }
    return result;
  }

  // ─── Internals ─────────────────────────────────────────────────────────

  private identityOf(actor: UserContext): ApproverIdentity {
    return {
      id: actor.id,
      roleCodes: actor.roleCodes,
      divisionId: actor.divisionId,
    };
  }

  private isDivisionHead(identity: ApproverIdentity): boolean {
    return (
      identity.roleCodes.includes(ROLES.KEPALA_DIVISI) &&
      Boolean(identity.divisionId)
    );
  }

  private ownsStep(
    step: UserApprovalStep,
    identity: ApproverIdentity,
  ): boolean {
    if (step.approverType === APPROVER_TYPE.DIVISION_HEAD) {
      return (
        this.isDivisionHead(identity) && step.divisionId === identity.divisionId
      );
    }
    return step.approverUserId === identity.id;
  }

  private stepsTable(): string {
    return this.steps.metadata.tablePath
      .split('.')
      .map((part) => `"${part}"`)
      .join('.');
  }

  /** Narrows `request` to open requests whose pending step belongs to `identity`. */
  private whereAwaiting(
    qb: SelectQueryBuilder<UserApprovalRequest>,
    identity: ApproverIdentity,
  ): void {
    const conditions = ['pending.approver_user_id = :me'];
    if (this.isDivisionHead(identity)) {
      conditions.push(
        `(pending.approver_type = '${APPROVER_TYPE.DIVISION_HEAD}' AND pending.division_id = :myDivision)`,
      );
    }

    qb.andWhere('request.status = :open', {
      open: APPROVAL_REQUEST_STATUS.PENDING,
    })
      .andWhere('request.user_id <> :me', { me: identity.id })
      .andWhere(
        `EXISTS (SELECT 1 FROM ${this.stepsTable()} pending WHERE pending.request_id = request.id AND pending.status = '${APPROVAL_STEP_STATUS.PENDING}' AND (${conditions.join(' OR ')}))`,
        { me: identity.id, myDivision: identity.divisionId },
      );
  }

  private baseListQuery(): SelectQueryBuilder<UserApprovalRequest> {
    return this.requests
      .createQueryBuilder('request')
      .leftJoinAndSelect('request.user', 'target')
      .leftJoinAndSelect('target.division', 'targetDivision')
      .leftJoinAndSelect('target.directorate', 'targetDirectorate')
      .leftJoinAndSelect('request.requestedBy', 'requestedBy');
  }

  private loadSteps(requestId: string): Promise<UserApprovalStep[]> {
    return this.steps.find({
      where: { requestId },
      relations: { division: true, approverUser: true, actedBy: true },
      order: { stepOrder: 'ASC' },
    });
  }

  private async toResponses(
    requests: UserApprovalRequest[],
    identity: ApproverIdentity,
  ): Promise<ApprovalRequestResponse[]> {
    if (requests.length === 0) return [];

    const steps = await this.steps.find({
      where: {
        requestId: In(requests.map((request) => request.id)),
        status: APPROVAL_STEP_STATUS.PENDING,
      },
      relations: { division: true, approverUser: true },
    });
    const pendingByRequest = new Map(
      steps.map((step) => [step.requestId, step]),
    );
    const heads = await this.divisionHeadsByDivision(steps);

    return requests.map((request) =>
      this.toResponse(
        request,
        pendingByRequest.get(request.id) ?? null,
        heads,
        identity,
      ),
    );
  }

  private async toDetail(
    request: UserApprovalRequest,
    steps: UserApprovalStep[],
    identity: ApproverIdentity,
  ): Promise<ApprovalRequestDetail> {
    const heads = await this.divisionHeadsByDivision(steps);
    const pending =
      steps.find((step) => step.status === APPROVAL_STEP_STATUS.PENDING) ??
      null;

    return {
      ...this.toResponse(request, pending, heads, identity),
      steps: steps.map((step) => this.toStepResponse(step, heads)),
    };
  }

  private toResponse(
    request: UserApprovalRequest,
    pending: UserApprovalStep | null,
    heads: Map<string, User[]>,
    identity: ApproverIdentity,
  ): ApprovalRequestResponse {
    const target = request.user;
    return {
      id: request.id,
      status: request.status,
      currentStep: request.currentStep,
      totalSteps: request.totalSteps,
      createdAt: request.createdAt.toISOString(),
      completedAt: request.completedAt?.toISOString() ?? null,
      user: target
        ? {
            ...toPerson(target),
            status: target.status,
            division: target.division
              ? {
                  id: target.division.id,
                  code: target.division.code,
                  name: target.division.name,
                }
              : null,
            directorate: target.directorate
              ? {
                  id: target.directorate.id,
                  code: target.directorate.code,
                  name: target.directorate.name,
                }
              : null,
          }
        : null,
      requestedBy: request.requestedBy ? toPerson(request.requestedBy) : null,
      pendingStep: pending ? this.toStepResponse(pending, heads) : null,
      canAct:
        request.status === APPROVAL_REQUEST_STATUS.PENDING &&
        pending !== null &&
        request.userId !== identity.id &&
        this.ownsStep(pending, identity),
    };
  }

  private toStepResponse(
    step: UserApprovalStep,
    heads: Map<string, User[]>,
  ): ApprovalStepResponse {
    return {
      id: step.id,
      stepOrder: step.stepOrder,
      approverType: step.approverType,
      status: step.status,
      division: step.division
        ? {
            id: step.division.id,
            code: step.division.code,
            name: step.division.name,
          }
        : null,
      approverUser: step.approverUser ? toPerson(step.approverUser) : null,
      candidates:
        step.approverType === APPROVER_TYPE.DIVISION_HEAD && step.divisionId
          ? (heads.get(step.divisionId) ?? []).map(toPerson)
          : [],
      actedBy: step.actedBy ? toPerson(step.actedBy) : null,
      actedAt: step.actedAt?.toISOString() ?? null,
      note: step.note,
    };
  }

  private async divisionHeadsByDivision(
    steps: UserApprovalStep[],
  ): Promise<Map<string, User[]>> {
    const divisionIds = [
      ...new Set(
        steps
          .filter((step) => step.approverType === APPROVER_TYPE.DIVISION_HEAD)
          .map((step) => step.divisionId)
          .filter((value): value is string => Boolean(value)),
      ),
    ];
    const result = new Map<string, User[]>();
    if (divisionIds.length === 0) return result;

    const heads = await this.findDivisionHeads(divisionIds);
    for (const head of heads) {
      const bucket = result.get(head.divisionId as string) ?? [];
      bucket.push(head);
      result.set(head.divisionId as string, bucket);
    }
    return result;
  }

  /** Active users holding `division_head` in the given division(s). */
  findDivisionHeads(
    divisionIds: string | string[],
    manager?: EntityManager,
    excludeUserId?: string,
  ): Promise<User[]> {
    const ids = Array.isArray(divisionIds) ? divisionIds : [divisionIds];
    const repository = manager ? manager.getRepository(User) : this.users;

    const qb = repository
      .createQueryBuilder('head')
      .innerJoin('head.roles', 'headRole', 'headRole.code = :code', {
        code: ROLES.KEPALA_DIVISI,
      })
      .where('head.division_id IN (:...ids)', { ids })
      .andWhere('head.status = :active', { active: 'active' })
      .orderBy('head.display_name', 'ASC');

    if (excludeUserId) {
      qb.andWhere('head.id <> :excludeUserId', { excludeUserId });
    }
    return qb.getMany();
  }
}

function toPerson(user: User): PersonRef {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
  };
}
