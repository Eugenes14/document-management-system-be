import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { RoleCode } from '../../../common/constants/role.constants';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.interface';
import type { JwtConfig } from '../../../config/jwt.config';
import { permissionKeysFromRoles } from '../../roles/roles.util';
import { UsersService } from '../../users/users.service';

export interface JwtPayload {
  sub: string;
  username: string;
  roles: string[];
  jti: string;
}

export type { AuthenticatedUser };

/**
 * Resolves permissions from the user's current roles on every request
 * (§10.1) rather than trusting a claim baked into the token — a role change
 * takes effect immediately, and a deactivated user is rejected here too.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    const jwtConfig = configService.getOrThrow<JwtConfig>('jwt');

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtConfig.secret,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.usersService.findEntityById(payload.sub);

    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('Your session is no longer valid.');
    }

    return {
      sub: user.id,
      username: user.username,
      email: user.email,
      displayName: user.displayName,
      roles: user.roles.map((role) => role.code) as RoleCode[],
      permissions: permissionKeysFromRoles(user.roles),
      directorateId: user.directorateId ?? null,
      divisionId: user.divisionId ?? null,
      canViewBranchDocuments: user.canViewBranchDocuments ?? false,
      canViewShareholderDocuments: user.canViewShareholderDocuments ?? false,
    };
  }
}
