/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument, @typescript-eslint/unbound-method -- hand-rolled TypeORM fakes; typing every chain method adds noise without catching anything. */
import type { DataSource, EntityManager } from 'typeorm';
import type { ActivityLogService } from '../../common/activity/activity-log.service';
import type { UserContext } from '../documents/user-context';
import { PriorityApprover } from '../priority-approvers/entities/priority-approver.entity';
import { User } from '../users/entities/user.entity';
import { UserApprovalRequest } from './entities/user-approval-request.entity';
import { UserApprovalStep } from './entities/user-approval-step.entity';
import type { UserApprovalMailer } from './user-approval.mailer';
import { UserApprovalsService } from './user-approvals.service';

/** A query builder whose every chain method returns itself and resolves to `result`. */
function fakeQb(result: unknown) {
  const qb: any = {};
  for (const method of [
    'setLock',
    'where',
    'andWhere',
    'innerJoin',
    'orderBy',
    'leftJoinAndSelect',
  ]) {
    qb[method] = jest.fn(() => qb);
  }
  qb.getOne = jest.fn().mockResolvedValue(result);
  qb.getMany = jest.fn().mockResolvedValue(result);
  return qb;
}

function fakeRepo(overrides: Record<string, unknown> = {}) {
  return {
    create: jest.fn((value: unknown) => value),
    save: jest.fn((value: any) =>
      Promise.resolve(
        Array.isArray(value) ? value : { id: value.id ?? 'new-id', ...value },
      ),
    ),
    update: jest.fn().mockResolvedValue(undefined),
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    ...overrides,
  };
}

function actor(overrides: Partial<UserContext> = {}): UserContext {
  return {
    id: 'kadiv-1',
    email: 'kadiv@example.com',
    username: 'kadiv',
    displayName: 'Kadiv',
    roleCodes: ['division_head'],
    permissionKeys: [],
    directorateId: 'dir-1',
    divisionId: 'div-1',
    ...overrides,
  };
}

function step(overrides: Partial<UserApprovalStep>): UserApprovalStep {
  return {
    id: `step-${overrides.stepOrder}`,
    requestId: 'req-1',
    divisionId: null,
    approverUserId: null,
    actedById: null,
    actedAt: null,
    note: null,
    ...overrides,
  } as UserApprovalStep;
}

function build(repos: Map<unknown, any>) {
  const manager = {
    getRepository: jest.fn((entity: unknown) => repos.get(entity)),
  } as unknown as EntityManager;

  const dataSource = {
    transaction: jest.fn((work: (m: EntityManager) => unknown) =>
      work(manager),
    ),
  } as unknown as DataSource;

  const activityLogService = {
    log: jest.fn().mockResolvedValue(undefined),
  } as unknown as ActivityLogService;

  const mailer = {
    notifyCurrentApprovers: jest.fn().mockResolvedValue(undefined),
    notifyAdminsOfOutcome: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<UserApprovalMailer>;

  const service = new UserApprovalsService(
    fakeRepo() as any,
    fakeRepo({ exists: jest.fn().mockResolvedValue(false) }) as any,
    fakeRepo({ exists: jest.fn().mockResolvedValue(false) }) as any,
    fakeRepo() as any,
    dataSource,
    activityLogService,
    mailer,
  );
  jest.spyOn(service, 'findDetail').mockResolvedValue({} as any);

  return { service, manager, mailer };
}

describe('UserApprovalsService', () => {
  describe('startForUser', () => {
    it('builds the chain: division head first, then owners by sequence', async () => {
      const requests = fakeRepo();
      const steps = fakeRepo();
      const users = fakeRepo({
        createQueryBuilder: jest.fn(() => fakeQb([{ id: 'kadiv-1' }])),
      });
      const owners = fakeRepo({
        createQueryBuilder: jest.fn(() =>
          fakeQb([
            { userId: 'panggih', sequence: 1 },
            { userId: 'hasan', sequence: 2 },
          ]),
        ),
      });
      const { service, manager } = build(
        new Map<unknown, any>([
          [UserApprovalRequest, requests],
          [UserApprovalStep, steps],
          [User, users],
          [PriorityApprover, owners],
        ]),
      );

      const result = await service.startForUser(
        manager,
        { id: 'kabag-1', divisionId: 'div-1', username: 'kabag' },
        { id: 'admin-1', username: 'admin' },
      );

      expect(result.totalSteps).toBe(3);
      const saved = steps.save.mock.calls[0][0] as UserApprovalStep[];
      expect(
        saved.map((s) => [
          s.stepOrder,
          s.approverType,
          s.status,
          s.approverUserId ?? s.divisionId,
        ]),
      ).toEqual([
        [1, 'division_head', 'pending', 'div-1'],
        [2, 'priority_approver', 'waiting', 'panggih'],
        [3, 'priority_approver', 'waiting', 'hasan'],
      ]);
      expect(users.update).toHaveBeenCalledWith('kabag-1', {
        status: 'pending_approval',
      });
    });

    it('refuses when the division has no active head', async () => {
      const { service, manager } = build(
        new Map<unknown, any>([
          [UserApprovalRequest, fakeRepo()],
          [UserApprovalStep, fakeRepo()],
          [User, fakeRepo({ createQueryBuilder: jest.fn(() => fakeQb([])) })],
        ]),
      );

      await expect(
        service.startForUser(
          manager,
          { id: 'kabag-1', divisionId: 'div-1', username: 'kabag' },
          { id: 'admin-1', username: 'admin' },
        ),
      ).rejects.toMatchObject({
        response: { code: 'DIVISION_HEAD_NOT_FOUND' },
      });
    });
  });

  describe('approve / reject', () => {
    function chain(stepsList: UserApprovalStep[]) {
      const request = {
        id: 'req-1',
        userId: 'kabag-1',
        status: 'pending',
        currentStep: 1,
        totalSteps: stepsList.length,
      };
      const requests = fakeRepo({
        createQueryBuilder: jest.fn(() => fakeQb(request)),
      });
      const steps = fakeRepo({ find: jest.fn().mockResolvedValue(stepsList) });
      const users = fakeRepo({
        findOne: jest.fn().mockResolvedValue({ username: 'kabag' }),
      });
      const built = build(
        new Map<unknown, any>([
          [UserApprovalRequest, requests],
          [UserApprovalStep, steps],
          [User, users],
        ]),
      );
      return { ...built, request, users, stepsList };
    }

    const ctx = { ip: null, userAgent: null };

    it('refuses a division head of another division', async () => {
      const { service } = chain([
        step({
          stepOrder: 1,
          approverType: 'division_head',
          divisionId: 'div-1',
          status: 'pending',
        }),
      ]);

      await expect(
        service.approve(
          'req-1',
          actor({ divisionId: 'div-2' }),
          undefined,
          ctx,
        ),
      ).rejects.toMatchObject({ response: { code: 'NOT_CURRENT_APPROVER' } });
    });

    it('refuses an owner whose turn has not come yet', async () => {
      const { service } = chain([
        step({
          stepOrder: 1,
          approverType: 'division_head',
          divisionId: 'div-1',
          status: 'pending',
        }),
        step({
          stepOrder: 2,
          approverType: 'priority_approver',
          approverUserId: 'panggih',
          status: 'waiting',
        }),
      ]);

      await expect(
        service.approve(
          'req-1',
          actor({ id: 'panggih', roleCodes: ['directore'], divisionId: null }),
          undefined,
          ctx,
        ),
      ).rejects.toMatchObject({ response: { code: 'NOT_CURRENT_APPROVER' } });
    });

    it('hands the request to the next approver and emails them', async () => {
      const { service, request, stepsList, users, mailer } = chain([
        step({
          stepOrder: 1,
          approverType: 'division_head',
          divisionId: 'div-1',
          status: 'pending',
        }),
        step({
          stepOrder: 2,
          approverType: 'priority_approver',
          approverUserId: 'panggih',
          status: 'waiting',
        }),
      ]);

      await service.approve('req-1', actor(), 'ok', ctx);

      expect(stepsList[0]).toMatchObject({
        status: 'approved',
        actedById: 'kadiv-1',
        note: 'ok',
      });
      expect(stepsList[1].status).toBe('pending');
      expect(request).toMatchObject({ status: 'pending', currentStep: 2 });
      expect(users.update).not.toHaveBeenCalled();
      expect(mailer.notifyCurrentApprovers).toHaveBeenCalledWith('req-1');
    });

    it('activates the account on the last approval and tells the admins', async () => {
      const { service, request, users, mailer } = chain([
        step({
          stepOrder: 1,
          approverType: 'division_head',
          divisionId: 'div-1',
          status: 'approved',
        }),
        step({
          stepOrder: 2,
          approverType: 'priority_approver',
          approverUserId: 'hasan',
          status: 'pending',
        }),
      ]);

      await service.approve(
        'req-1',
        actor({ id: 'hasan', roleCodes: ['super_user'], divisionId: null }),
        undefined,
        ctx,
      );

      expect(request.status).toBe('approved');
      expect(users.update).toHaveBeenCalledWith('kabag-1', {
        status: 'active',
      });
      expect(mailer.notifyAdminsOfOutcome).toHaveBeenCalledWith('req-1');
    });

    it('rejects the account and stops the chain', async () => {
      const { service, request, users, mailer } = chain([
        step({
          stepOrder: 1,
          approverType: 'division_head',
          divisionId: 'div-1',
          status: 'pending',
        }),
        step({
          stepOrder: 2,
          approverType: 'priority_approver',
          approverUserId: 'panggih',
          status: 'waiting',
        }),
      ]);

      await service.reject('req-1', actor(), 'Bukan bawahan saya', ctx);

      expect(request.status).toBe('rejected');
      expect(users.update).toHaveBeenCalledWith('kabag-1', {
        status: 'rejected',
      });
      expect(mailer.notifyAdminsOfOutcome).toHaveBeenCalledWith('req-1');
      expect(mailer.notifyCurrentApprovers).not.toHaveBeenCalled();
    });
  });
});
