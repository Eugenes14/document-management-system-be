import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { UserApprovalsService } from './user-approvals.service';

/**
 * Lets through division heads, priority approvers, and anyone still holding
 * an open step. Being a project owner is data, not a role, so neither
 * `@Roles()` nor `@RequirePermissions()` can express it.
 *
 * Runs after the global `JwtAuthGuard`, which has already put a freshly
 * re-read `request.user` in place.
 */
@Injectable()
export class ApproverGuard implements CanActivate {
  constructor(private readonly approvals: UserApprovalsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>().user;

    if (!user) throw new ForbiddenException('You are not an approver.');

    const access = await this.approvals.getAccess({
      id: user.sub,
      roleCodes: user.roles,
      divisionId: user.divisionId,
    });

    if (!access.canApprove) {
      throw new ForbiddenException({
        message: 'You are not an approver.',
        code: 'FORBIDDEN',
      });
    }
    return true;
  }
}
