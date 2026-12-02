import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { PermissionKey } from '../constants/permission.constants';
import { ANY_PERMISSION_KEY } from '../decorators/any-permission.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import type { AuthenticatedUser } from '../types/authenticated-user.interface';

/** Carries a machine-readable `code` so clients need not parse the message (DMS section 14). */
const FORBIDDEN_BODY = {
  message: 'You do not have permission to perform this action.',
  code: 'FORBIDDEN',
};

/**
 * Global guard: `@RequirePermissions()` requires every listed key (all-of);
 * `@AnyPermission()` requires at least one (any-of). Passes when neither is
 * declared.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredAll = this.reflector.getAllAndOverride<PermissionKey[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredAny = this.reflector.getAllAndOverride<PermissionKey[]>(
      ANY_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (
      (!requiredAll || requiredAll.length === 0) &&
      (!requiredAny || requiredAny.length === 0)
    ) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const granted = new Set(request.user?.permissions ?? []);

    if (
      requiredAll?.length &&
      !requiredAll.every((permission) => granted.has(permission))
    ) {
      throw new ForbiddenException(FORBIDDEN_BODY);
    }

    if (
      requiredAny?.length &&
      !requiredAny.some((permission) => granted.has(permission))
    ) {
      throw new ForbiddenException(FORBIDDEN_BODY);
    }

    return true;
  }
}
