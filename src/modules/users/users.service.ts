import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { FindOptionsRelations } from 'typeorm';
import { DataSource, IsNull, Raw, Repository } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import { ROLES } from '../../common/constants/role.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import { normalizeEmail } from '../../common/utils/email.util';
import {
  generateRandomPassword,
  hashPassword,
  verifyPassword,
} from '../../common/utils/password.util';
import type { Paginated } from '../../common/utils/pagination.util';
import { applySearchAndSort } from '../../database/base.repository.util';
import { paginateQueryBuilder } from '../../common/utils/pagination.util';
import type { JwtConfig } from '../../config/jwt.config';
import { Directorate } from '../directorate/entities/directorate.entity';
import { Division } from '../division/entities/division.entity';
import type { Role } from '../roles/entities/role.entity';
import { RolesService } from '../roles/roles.service';
import {
  type ApprovalSummary,
  UserApprovalsService,
} from '../user-approvals/user-approvals.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User, type UserStatus } from './entities/user.entity';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface UserResponse {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl?: string;
  roles: string[];
  status: UserStatus;
  directorateId: string | null;
  divisionId: string | null;
  canViewBranchDocuments: boolean;
  canViewShareholderDocuments: boolean;
  /** Newest department-head approval request, `null` when there never was one. */
  approval: ApprovalSummary | null;
  lastLoginAt?: string;
  createdAt: string;
}

/** Who performed the change — the username for the log, the id for the approval request. */
export interface UserActor {
  id: string;
  username: string;
}

export interface CreateUserResult extends UserResponse {
  /**
   * Only present when the caller did not supply a password. This is the
   * ONLY moment the plaintext exists outside the user's own head — it is
   * never stored, logged, or retrievable again after this response. Hand it
   * to the user out of band and have them change it on first login.
   */
  temporaryPassword?: string;
}

const RELATIONS: FindOptionsRelations<User> = { roles: { permissions: true } };

@Injectable()
export class UsersService {
  private readonly jwtConfig: JwtConfig;

  constructor(
    @InjectRepository(User)
    private readonly repository: Repository<User>,
    @InjectRepository(Directorate)
    private readonly directorates: Repository<Directorate>,
    @InjectRepository(Division)
    private readonly divisions: Repository<Division>,
    private readonly rolesService: RolesService,
    private readonly activityLogService: ActivityLogService,
    private readonly userApprovals: UserApprovalsService,
    private readonly dataSource: DataSource,
    configService: ConfigService,
  ) {
    this.jwtConfig = configService.getOrThrow<JwtConfig>('jwt');
  }

  async findAll(query: ListUsersQueryDto): Promise<Paginated<UserResponse>> {
    let qb = this.repository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'role');

    qb = applySearchAndSort(qb, {
      alias: 'user',
      search: query.search,
      searchColumns: ['displayName', 'username', 'email'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      sortableColumns: SORTABLE_COLUMNS.users,
      defaultSortColumn: 'createdAt',
    });

    if (query.status)
      qb.andWhere('user.status = :status', { status: query.status });
    if (query.role) qb.andWhere('role.code = :role', { role: query.role });

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });
    const approvals = await this.userApprovals.summariesForUsers(
      result.items.map((user) => user.id),
    );

    return {
      ...result,
      items: result.items.map((user) =>
        this.toResponse(user, approvals.get(user.id) ?? null),
      ),
    };
  }

  /** Single-user response including the approval summary. */
  async findOneResponse(id: string): Promise<UserResponse> {
    const user = await this.findByIdOrThrow(id);
    const approvals = await this.userApprovals.summariesForUsers([user.id]);
    return this.toResponse(user, approvals.get(user.id) ?? null);
  }

  async findByIdOrThrow(id: string): Promise<User> {
    const user = await this.repository.findOne({
      where: { id },
      relations: RELATIONS,
    });
    if (!user) throw new NotFoundException('User not found.');
    return user;
  }

  async findAllActive(): Promise<UserResponse[]> {
    const users = await this.repository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'role')
      .where('user.status = :status', { status: 'active' })
      .orderBy('user.display_name', 'ASC')
      .getMany();

    return users.map((user) => this.toResponse(user));
  }

  /**
   * `/auth/me` needs the unit names, not just their ids (R-33). Kept apart
   * from `findEntityById` so the two extra joins are not paid on every single
   * authenticated request.
   */
  async findByIdWithUnits(id: string): Promise<User> {
    const user = await this.repository.findOne({
      where: { id },
      relations: {
        roles: { permissions: true },
        directorate: true,
        division: true,
      },
    });

    if (!user) throw new NotFoundException('User not found.');
    return user;
  }

  /** Used by JwtStrategy on every request; nullable, no throw. */
  findEntityById(id: string): Promise<User | null> {
    return this.repository.findOne({ where: { id }, relations: RELATIONS });
  }

  /**
   * The sign-in lookup. Compared lower-cased on both sides, so an account
   * saved before emails were normalized still signs in however it is typed.
   */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.repository.findOne({
      where: {
        email: Raw((column) => `LOWER(${column}) = :email`, {
          email: normalizeEmail(email),
        }),
      },
      relations: RELATIONS,
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        passwordHash: true,
        avatarUrl: true,
        phone: true,
        jobTitle: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        // Login needs the unit to work out whether the account is an approver.
        directorateId: true,
        divisionId: true,
      },
    });
  }

  /**
   * A department head is saved as `pending_approval` and a request goes to
   * the head of their division first (see `UserApprovalsService`). The user
   * row and the request commit together — a user must never sit in
   * `pending_approval` with no request that could ever release it.
   */
  async create(
    dto: CreateUserDto,
    actor: UserActor,
  ): Promise<CreateUserResult> {
    // Both checks ignore soft-deleted rows (the repository default), which
    // matches the partial unique indexes on the entity: a deleted account
    // releases its username and email for reuse.
    const email = normalizeEmail(dto.email);
    await this.assertUsernameAvailable(dto.username);
    await this.assertEmailAvailable(email);

    const roles = await this.resolveRoles(dto.roles);
    const units = await this.resolveUnits(
      roles,
      dto.directorateId,
      dto.divisionId,
    );
    const generatedPassword = generateRandomPassword();
    const passwordHash = await hashPassword(dto.password ?? generatedPassword);

    const needsApproval = requiresApproval(roles);

    const { saved, approval } = await this.dataSource.transaction(
      async (manager) => {
        const saved = await manager.getRepository(User).save(
          this.repository.create({
            username: dto.username,
            displayName: dto.displayName,
            email,
            status: needsApproval ? 'pending_approval' : dto.status,
            passwordHash,
            roles,
            directorateId: units.directorateId,
            divisionId: units.divisionId,
            canViewBranchDocuments: dto.canViewBranchDocuments ?? false,
            canViewShareholderDocuments:
              dto.canViewShareholderDocuments ?? false,
          }),
        );

        const approval = needsApproval
          ? await this.userApprovals.startForUser(manager, saved, actor)
          : null;

        return { saved, approval };
      },
    );

    if (approval) this.userApprovals.notifyCurrentStep(approval.requestId);

    await this.activityLogService.record({
      actor: actor.username,
      type: 'create',
      action: ACTIVITY_ACTION.userCreated,
      target: `: ${saved.username}`,
    });

    return {
      ...this.toResponse(
        saved,
        approval
          ? {
              id: approval.requestId,
              status: 'pending',
              currentStep: 1,
              totalSteps: approval.totalSteps,
            }
          : null,
      ),
      temporaryPassword: dto.password ? undefined : generatedPassword,
    };
  }

  /**
   * Re-opens approval when the edit makes someone a department head, or moves
   * an existing department head to another division — otherwise an admin
   * could skip the chain by creating a plain user and promoting it.
   *
   * While an account is `pending_approval` or `rejected`, its status belongs
   * to the approval flow and cannot be set here. Taking the department-head
   * role away ends that: the open request is cancelled and the account takes
   * the status sent (default `active`).
   */
  async update(
    id: string,
    dto: UpdateUserDto,
    actor: UserActor,
  ): Promise<UserResponse> {
    const user = await this.findByIdOrThrow(id);
    const wasDepartmentHead = requiresApproval(user.roles);
    const previousDivisionId = user.divisionId ?? null;
    const wasLocked = UserApprovalsService.isLockedStatus(user.status);

    if (dto.username && dto.username !== user.username) {
      await this.assertUsernameAvailable(dto.username, user.id);
      user.username = dto.username;
    }

    const email =
      dto.email !== undefined ? normalizeEmail(dto.email) : undefined;

    if (email && email !== user.email) {
      await this.assertEmailAvailable(email, user.id);
    }

    if (dto.displayName !== undefined) user.displayName = dto.displayName;
    if (email !== undefined) user.email = email;
    if (dto.roles !== undefined)
      user.roles = await this.resolveRoles(dto.roles);

    // Re-checked on every update, not just when a unit field is sent: adding
    // the `directore` role to an account that has no directorate would
    // otherwise leave it able to see nothing at all (R-20).
    const units = await this.resolveUnits(
      user.roles,
      dto.directorateId !== undefined ? dto.directorateId : user.directorateId,
      dto.divisionId !== undefined ? dto.divisionId : user.divisionId,
    );
    user.directorateId = units.directorateId;
    user.divisionId = units.divisionId;

    if (dto.canViewBranchDocuments !== undefined) {
      user.canViewBranchDocuments = dto.canViewBranchDocuments;
    }
    if (dto.canViewShareholderDocuments !== undefined) {
      user.canViewShareholderDocuments = dto.canViewShareholderDocuments;
    }

    const isDepartmentHead = requiresApproval(user.roles);
    const restartApproval =
      isDepartmentHead &&
      (!wasDepartmentHead || previousDivisionId !== user.divisionId);
    const releaseFromApproval = wasLocked && !isDepartmentHead;

    if (
      dto.status !== undefined &&
      dto.status !== user.status &&
      wasLocked &&
      !releaseFromApproval &&
      !restartApproval
    ) {
      throw lockedStatusError();
    }

    if (releaseFromApproval) {
      user.status = dto.status ?? 'active';
    } else if (!wasLocked && dto.status !== undefined) {
      user.status = dto.status;
    }

    const { saved, requestId } = await this.dataSource.transaction(
      async (manager) => {
        if (releaseFromApproval) {
          await this.userApprovals.cancelPending(manager, user.id);
        }

        const saved = await manager.getRepository(User).save(user);

        if (!restartApproval) return { saved, requestId: null };

        const approval = await this.userApprovals.startForUser(
          manager,
          saved,
          actor,
        );
        return { saved, requestId: approval.requestId };
      },
    );

    if (requestId) this.userApprovals.notifyCurrentStep(requestId);

    await this.activityLogService.record({
      actor: actor.username,
      type: 'update',
      action: restartApproval
        ? ACTIVITY_ACTION.userUpdatedApprovalRequested
        : ACTIVITY_ACTION.userUpdated,
      target: `: ${saved.username}`,
    });

    return this.findOneResponse(saved.id);
  }

  async updateStatus(
    id: string,
    dto: UpdateStatusDto,
    actor: string,
  ): Promise<UserResponse> {
    const user = await this.findByIdOrThrow(id);
    if (UserApprovalsService.isLockedStatus(user.status)) {
      throw lockedStatusError();
    }
    user.status = dto.status;
    const saved = await this.repository.save(user);

    await this.activityLogService.record({
      actor,
      type: 'update',
      action:
        dto.status === 'active'
          ? ACTIVITY_ACTION.userActivated(saved.displayName)
          : ACTIVITY_ACTION.userDeactivated(saved.displayName),
      target: `: ${saved.username}`,
    });

    return this.toResponse(saved);
  }

  async remove(id: string, actor: string): Promise<void> {
    const user = await this.findByIdOrThrow(id);
    await this.dataSource.transaction(async (manager) => {
      // An open request for a deleted account would sit in someone's queue
      // forever, pointing at a user nobody can see any more.
      await this.userApprovals.cancelPending(manager, user.id);
      await manager.getRepository(User).softRemove(user);
    });

    await this.activityLogService.record({
      actor,
      type: 'delete',
      action: ACTIVITY_ACTION.userDeleted(user.displayName),
      target: `: ${user.username}`,
    });
  }

  async touchLastLogin(id: string): Promise<void> {
    await this.repository.update(id, { lastLoginAt: new Date() });
  }

  findByIdWithPassword(id: string): Promise<User | null> {
    return this.repository.findOne({
      where: { id },
      relations: RELATIONS,
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        passwordHash: true,
        avatarUrl: true,
        phone: true,
        jobTitle: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /** Self-service update: no role/status/username changes here, only the caller's own contact details. */
  async updateOwnProfile(
    id: string,
    dto: {
      displayName?: string;
      email?: string;
      phone?: string;
      jobTitle?: string;
    },
  ): Promise<User> {
    const user = await this.findByIdOrThrow(id);

    const email = dto.email ? normalizeEmail(dto.email) : undefined;

    if (email && email !== user.email) {
      await this.assertEmailAvailable(email, user.id);
      user.email = email;
    }

    if (dto.displayName !== undefined) user.displayName = dto.displayName;
    if (dto.phone !== undefined) user.phone = dto.phone;
    if (dto.jobTitle !== undefined) user.jobTitle = dto.jobTitle;

    return this.repository.save(user);
  }

  async updateAvatar(id: string, avatarUrl: string): Promise<void> {
    await this.repository.update(id, { avatarUrl });
  }

  async changePassword(
    id: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.findByIdWithPassword(id);
    if (!user) throw new NotFoundException('User not found.');

    const currentIsValid = await verifyPassword(
      user.passwordHash,
      currentPassword,
    );
    if (!currentIsValid) {
      throw new AppException(
        'Your current password is incorrect.',
        HttpStatus.UNAUTHORIZED,
        'INVALID_PASSWORD',
      );
    }

    user.passwordHash = await hashPassword(newPassword);
    await this.repository.save(user);
  }

  toResponse(
    user: User,
    approval: ApprovalSummary | null = null,
  ): UserResponse {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      avatarUrl: user.avatarUrl,
      // Codes, not names: the same values `CreateUserDto.roles` accepts and the
      // `?role=` filter matches, so a response can be sent straight back.
      roles: user.roles.map((role) => role.code),
      status: user.status,
      directorateId: user.directorateId ?? null,
      divisionId: user.divisionId ?? null,
      canViewBranchDocuments: user.canViewBranchDocuments ?? false,
      canViewShareholderDocuments: user.canViewShareholderDocuments ?? false,
      approval,
      lastLoginAt: user.lastLoginAt?.toISOString(),
      createdAt: user.createdAt.toISOString(),
    };
  }

  /**
   * `excludeId` lets an update ignore the row being edited. Soft-deleted rows
   * are invisible here by design — they no longer hold their identifiers, and
   * the partial unique indexes on `User` agree.
   */
  private async assertUsernameAvailable(
    username: string,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.repository.findOne({ where: { username } });
    if (existing && existing.id !== excludeId) {
      throw new AppException(
        'That username is already taken.',
        HttpStatus.CONFLICT,
        'USERNAME_TAKEN',
      );
    }
  }

  private async assertEmailAvailable(
    email: string,
    excludeId?: string,
  ): Promise<void> {
    // Case-insensitive: two accounts differing only in case would make
    // sign-in by email ambiguous.
    const existing = await this.repository.findOne({
      where: {
        email: Raw((column) => `LOWER(${column}) = :email`, {
          email: normalizeEmail(email),
        }),
      },
    });
    if (existing && existing.id !== excludeId) {
      throw new AppException(
        'That email is already in use.',
        HttpStatus.CONFLICT,
        'EMAIL_TAKEN',
      );
    }
  }

  /**
   * Works out which unit the account belongs to and refuses the combinations
   * that would leave a user unable to see anything (DMS section 5.6).
   *
   * A division always wins: the directorate is read from `divisions` rather
   * than taken from the request, so the two can never disagree (R-32).
   */
  private async resolveUnits(
    roles: Role[],
    directorateId: string | null | undefined,
    divisionId: string | null | undefined,
  ): Promise<{ directorateId: string | null; divisionId: string | null }> {
    const codes = roles.map((role) => role.code);
    let resolvedDirectorateId = directorateId ?? null;

    if (divisionId) {
      const division = await this.divisions.findOne({
        where: { id: divisionId, deletedAt: IsNull() },
      });

      if (!division) {
        throw new AppException(
          'That division does not exist.',
          HttpStatus.UNPROCESSABLE_ENTITY,
          'UNIT_NOT_FOUND',
        );
      }

      resolvedDirectorateId = division.directorate_id;
    } else if (resolvedDirectorateId) {
      const directorate = await this.directorates.findOne({
        where: { id: resolvedDirectorateId, deletedAt: IsNull() },
      });

      if (!directorate) {
        throw new AppException(
          'That directorate does not exist.',
          HttpStatus.UNPROCESSABLE_ENTITY,
          'UNIT_NOT_FOUND',
        );
      }
    }

    if (codes.includes(ROLES.DIREKTUR) && !resolvedDirectorateId) {
      throw new AppException(
        'A director must be assigned to a directorate.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'DIRECTORATE_REQUIRED',
      );
    }

    const needsDivision =
      codes.includes(ROLES.KEPALA_DIVISI) ||
      codes.includes(ROLES.KEPALA_BAGIAN);

    if (needsDivision && !divisionId) {
      throw new AppException(
        'A division or department head must be assigned to a division.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'DIVISION_REQUIRED',
      );
    }

    return {
      directorateId: resolvedDirectorateId,
      divisionId: divisionId ?? null,
    };
  }

  private async resolveRoles(codes: string[]): Promise<Role[]> {
    if (!this.jwtConfig.multiRole && codes.length > 1) {
      throw new AppException(
        'This deployment allows only one role per user.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'MULTIPLE_ROLES_NOT_ALLOWED',
      );
    }

    return this.rolesService.findEntitiesByCodes(codes);
  }
}

/** Only department heads go through the approval chain. */
function requiresApproval(roles: Role[]): boolean {
  return roles.some((role) => role.code === ROLES.KEPALA_BAGIAN);
}

function lockedStatusError(): AppException {
  return new AppException(
    'This account is waiting for, or was refused, department-head approval. Its status can only change through the approval flow.',
    HttpStatus.CONFLICT,
    'USER_APPROVAL_LOCKED',
  );
}
