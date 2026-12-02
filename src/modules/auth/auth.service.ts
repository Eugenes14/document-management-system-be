import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import { verifyPassword } from '../../common/utils/password.util';
import type { JwtConfig } from '../../config/jwt.config';
import { UserApprovalsService } from '../user-approvals/user-approvals.service';
import type { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { serializeAuthResponse, type AuthResponse } from './auth.serializer';
import type { JwtPayload } from './strategies/jwt.strategy';
import { RequestContext } from '../documents/document-access.service';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface RefreshPayload {
  sub: string;
}

export interface LoginResult {
  response: AuthResponse;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly jwtConfig: JwtConfig;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly activityLogService: ActivityLogService,
    private readonly userApprovals: UserApprovalsService,
    configService: ConfigService,
  ) {
    this.jwtConfig = configService.getOrThrow<JwtConfig>('jwt');
  }

  async login(
    email: string,
    password: string,
    request: RequestContext,
  ): Promise<LoginResult> {
    const user = await this.usersService.findByEmailWithPassword(email);

    // Identical message whether the email is unknown or the password is
    // wrong (spec section 9.4) - never let a login form confirm an account exists.
    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      throw new AppException(
        'Incorrect email or password.',
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
      );
    }

    // Checked only after the password, so these distinct messages cannot be
    // used to probe which emails exist.
    if (user.status === 'pending_approval') {
      throw new AppException(
        'This account is still waiting for approval from the division head and project owners.',
        HttpStatus.FORBIDDEN,
        'ACCOUNT_PENDING_APPROVAL',
      );
    }

    if (user.status === 'rejected') {
      throw new AppException(
        'This account was not approved. Contact an administrator.',
        HttpStatus.FORBIDDEN,
        'ACCOUNT_REJECTED',
      );
    }

    if (user.status !== 'active') {
      throw new AppException(
        'This account has been deactivated. Contact an administrator.',
        HttpStatus.FORBIDDEN,
        'ACCOUNT_INACTIVE',
      );
    }

    await this.usersService.touchLastLogin(user.id);
    await this.activityLogService.logSafely({
      actor: user.username,
      type: 'login',
      action: ACTIVITY_ACTION.login,
      target: `User: ${user.username}`,
      targetId: user.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { userId: user.id },
    });

    const roleCodes = user.roles.map((role) => role.code);
    const token = this.signAccessToken(user.id, user.username, roleCodes);
    const refreshToken = this.signRefreshToken(user.id);

    return {
      response: await this.serialize(user, token),
      refreshToken,
    };
  }

  async me(userId: string): Promise<AuthResponse> {
    const user = await this.usersService.findByIdWithUnits(userId);
    const token = this.signAccessToken(
      user.id,
      user.username,
      user.roles.map((role) => role.code),
    );
    return this.serialize(user, token);
  }

  /**
   * Reads the httpOnly refresh cookie and issues a fresh access token.
   * Recommended production posture (spec section 10.1); the current frontend does not
   * call this yet, so treat it as an extension point, not a load-bearing path.
   */
  async refresh(refreshToken: string): Promise<LoginResult> {
    let payload: RefreshPayload;

    try {
      payload = this.jwtService.verify<RefreshPayload>(refreshToken, {
        secret: this.jwtConfig.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException(
        'Your session has expired. Please log in again.',
      );
    }

    const user = await this.usersService.findByIdOrThrow(payload.sub);
    const roleCodes = user.roles.map((role) => role.code);
    const token = this.signAccessToken(user.id, user.username, roleCodes);
    const nextRefreshToken = this.signRefreshToken(user.id);

    return {
      response: await this.serialize(user, token),
      refreshToken: nextRefreshToken,
    };
  }

  /** The envelope plus `approval`, which decides whether the approval menu shows. */
  private async serialize(user: User, token: string): Promise<AuthResponse> {
    const approval = await this.userApprovals.getAccess({
      id: user.id,
      roleCodes: user.roles.map((role) => role.code),
      divisionId: user.divisionId ?? null,
    });
    return serializeAuthResponse(
      user,
      token,
      this.jwtConfig.multiRole,
      approval,
    );
  }

  get refreshCookieMaxAgeMs(): number {
    return parseDurationToMs(this.jwtConfig.refreshExpiresIn);
  }

  private signAccessToken(
    sub: string,
    username: string,
    roles: string[],
  ): string {
    const payload: JwtPayload = { sub, username, roles, jti: randomUUID() };
    return this.jwtService.sign(payload, {
      secret: this.jwtConfig.secret,
      expiresIn: this.jwtConfig.expiresIn,
    });
  }

  private signRefreshToken(sub: string): string {
    const payload: RefreshPayload = { sub };
    return this.jwtService.sign(payload, {
      secret: this.jwtConfig.refreshSecret,
      expiresIn: this.jwtConfig.refreshExpiresIn,
    });
  }
}

/** Parses a jsonwebtoken-style duration string ("1d", "15m", "7d") into milliseconds. */
function parseDurationToMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;

  const value = Number(match[1]);
  const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[
    match[2] as 's' | 'm' | 'h' | 'd'
  ];
  return value * unitMs;
}
