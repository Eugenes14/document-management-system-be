/* eslint-disable @typescript-eslint/unbound-method -- Jest's toHaveBeenCalledWith never invokes `this`; referencing a jest.fn() mock method by itself is the standard pattern and is not actually unsafe here. */
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { hashPassword } from '../../common/utils/password.util';
import type { UserApprovalsService } from '../user-approvals/user-approvals.service';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

/** Login without a client IP or user agent, as a direct service call has none. */
const NO_REQUEST = { ip: null, userAgent: null };

describe('AuthService', () => {
  const jwtConfig = {
    secret: 'access-secret',
    expiresIn: '1d',
    refreshSecret: 'refresh-secret',
    refreshExpiresIn: '7d',
    multiRole: false,
  };

  function build() {
    const usersService = {
      findByEmailWithPassword: jest.fn(),
      touchLastLogin: jest.fn().mockResolvedValue(undefined),
      findByIdOrThrow: jest.fn(),
    } as unknown as jest.Mocked<UsersService>;

    const jwtService = {
      sign: jest.fn().mockReturnValue('signed.jwt.token'),
      verify: jest.fn(),
    } as unknown as jest.Mocked<JwtService>;

    const activityLogService = {
      record: jest.fn().mockResolvedValue(undefined),
      logSafely: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<ActivityLogService>;

    const configService = {
      getOrThrow: jest.fn().mockReturnValue(jwtConfig),
    } as unknown as ConfigService;

    const userApprovals = {
      getAccess: jest.fn().mockResolvedValue({
        canApprove: false,
        asDivisionHead: false,
        asPriorityApprover: false,
      }),
    } as unknown as jest.Mocked<UserApprovalsService>;

    const service = new AuthService(
      usersService,
      jwtService,
      activityLogService,
      userApprovals,
      configService,
    );
    return { service, usersService, jwtService, activityLogService };
  }

  it('rejects an unknown email with INVALID_CREDENTIALS, not a 404', async () => {
    const { service, usersService } = build();
    (usersService.findByEmailWithPassword as jest.Mock).mockResolvedValue(null);

    await expect(
      service.login('ghost@example.com', 'whatever', NO_REQUEST),
    ).rejects.toMatchObject({
      response: { code: 'INVALID_CREDENTIALS' },
      status: 401,
    });
  });

  it('rejects a wrong password with the identical INVALID_CREDENTIALS message', async () => {
    const { service, usersService } = build();
    const passwordHash = await hashPassword('correct-password');
    (usersService.findByEmailWithPassword as jest.Mock).mockResolvedValue({
      id: 'u1',
      username: 'admin',
      passwordHash,
      status: 'active',
      roles: [],
    });

    await expect(
      service.login('admin@example.com', 'wrong-password', NO_REQUEST),
    ).rejects.toMatchObject({
      response: { code: 'INVALID_CREDENTIALS' },
      status: 401,
    });
  });

  it('rejects a correct password for an inactive account with ACCOUNT_INACTIVE', async () => {
    const { service, usersService } = build();
    const passwordHash = await hashPassword('correct-password');
    (usersService.findByEmailWithPassword as jest.Mock).mockResolvedValue({
      id: 'u1',
      username: 'admin',
      passwordHash,
      status: 'inactive',
      roles: [],
    });

    await expect(
      service.login('admin@example.com', 'correct-password', NO_REQUEST),
    ).rejects.toMatchObject({
      response: { code: 'ACCOUNT_INACTIVE' },
      status: 403,
    });
  });

  it.each([
    ['pending_approval', 'ACCOUNT_PENDING_APPROVAL'],
    ['rejected', 'ACCOUNT_REJECTED'],
  ])(
    'rejects a correct password for a %s account with %s',
    async (status, code) => {
      const { service, usersService } = build();
      const passwordHash = await hashPassword('correct-password');
      (usersService.findByEmailWithPassword as jest.Mock).mockResolvedValue({
        id: 'u1',
        username: 'kabag',
        passwordHash,
        status,
        roles: [],
      });

      await expect(
        service.login('kabag@example.com', 'correct-password', {
          ip: null,
          userAgent: null,
        }),
      ).rejects.toMatchObject({ response: { code }, status: 403 });
    },
  );

  it('issues an access token and a refresh token on a successful login', async () => {
    const { service, usersService, jwtService, activityLogService } = build();
    const passwordHash = await hashPassword('correct-password');
    (usersService.findByEmailWithPassword as jest.Mock).mockResolvedValue({
      id: 'u1',
      username: 'admin',
      displayName: 'Admin',
      email: 'admin@example.com',
      passwordHash,
      status: 'active',
      roles: [
        { id: 'r1', name: 'Super Admin', code: 'super_admin', permissions: [] },
      ],
    });

    const { response, refreshToken } = await service.login(
      'admin@example.com',
      'correct-password',
      { ip: null, userAgent: null },
    );

    const { sign } = jwtService;
    const { touchLastLogin, findByEmailWithPassword } = usersService;
    const { logSafely } = activityLogService;

    // Signed in by email; the username still names the actor everywhere else.
    expect(findByEmailWithPassword).toHaveBeenCalledWith('admin@example.com');
    expect(response.token).toBe('signed.jwt.token');
    expect(refreshToken).toBe('signed.jwt.token');
    expect(sign).toHaveBeenCalledTimes(2);
    expect(touchLastLogin).toHaveBeenCalledWith('u1');
    expect(logSafely).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'login', actor: 'admin' }),
    );
    expect(response.approval).toEqual({
      canApprove: false,
      asDivisionHead: false,
      asPriorityApprover: false,
    });
  });
});
