import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { ROLES } from '../../common/constants/role.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import type { RequestContext } from '../documents/document-access.service';
import { toUserContext } from '../documents/user-context';
import { ApproverGuard } from './approver.guard';
import { ApproveUserDto, RejectUserDto } from './dto/approval-decision.dto';
import { ListUserApprovalsQueryDto } from './dto/list-user-approvals-query.dto';
import { UserApprovalsService } from './user-approvals.service';

function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

@ApiTags('user-approvals')
@ApiBearerAuth()
@Controller('user-approvals')
export class UserApprovalsController {
  constructor(private readonly service: UserApprovalsService) {}

  /** The approval timeline on the admin's user screen. `null` when the user never needed approval. */
  @Get('users/:userId')
  @Roles(ROLES.SUPER_ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_VIEW)
  findForUser(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.findLatestForUser(userId, toUserContext(actor));
  }

  @Get()
  @UseGuards(ApproverGuard)
  findAll(
    @Query() query: ListUserApprovalsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.listForApprover(toUserContext(actor), query);
  }

  @Get('pending-count')
  @UseGuards(ApproverGuard)
  pendingCount(@CurrentUser() actor: AuthenticatedUser) {
    return this.service.pendingCount(toUserContext(actor));
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    // Access is decided per request inside the service: approvers on this
    // chain and super admins only.
    return this.service.findDetail(id, toUserContext(actor));
  }

  @Post(':id/approve')
  @UseGuards(ApproverGuard)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.service.approve(
      id,
      toUserContext(actor),
      dto.note,
      requestContext(request),
    );
  }

  @Post(':id/reject')
  @UseGuards(ApproverGuard)
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.service.reject(
      id,
      toUserContext(actor),
      dto.note,
      requestContext(request),
    );
  }
}
