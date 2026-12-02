import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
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
import { CreatePriorityApproverDto } from './dto/create-priority-approver.dto';
import { ListPriorityApproversQueryDto } from './dto/list-priority-approvers-query.dto';
import { ReorderPriorityApproversDto } from './dto/reorder-priority-approvers.dto';
import { UpdatePriorityApproverDto } from './dto/update-priority-approver.dto';
import { PriorityApproversService } from './priority-approvers.service';

function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

/**
 * Who signs off on new department heads is a security setting, not ordinary
 * master data, so it stays with `super_admin` alone.
 */
@ApiTags('priority-approvers')
@ApiBearerAuth()
@Controller('priority-approvers')
@Roles(ROLES.SUPER_ADMIN)
export class PriorityApproversController {
  constructor(private readonly service: PriorityApproversService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PRIORITY_APPROVERS_VIEW)
  findAll(@Query() query: ListPriorityApproversQueryDto) {
    return this.service.findAll(query);
  }

  // Declared before `:id` so "reorder" is never parsed as an id.
  @Put('reorder')
  @RequirePermissions(PERMISSIONS.PRIORITY_APPROVERS_UPDATE)
  reorder(
    @Body() dto: ReorderPriorityApproversDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.service.reorder(
      dto,
      toUserContext(actor),
      requestContext(request),
    );
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.PRIORITY_APPROVERS_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service
      .findByIdOrThrow(id)
      .then((approver) => this.service.toResponse(approver));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PRIORITY_APPROVERS_CREATE)
  create(
    @Body() dto: CreatePriorityApproverDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.service.create(
      dto,
      toUserContext(actor),
      requestContext(request),
    );
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.PRIORITY_APPROVERS_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePriorityApproverDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.service.update(
      id,
      dto,
      toUserContext(actor),
      requestContext(request),
    );
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.PRIORITY_APPROVERS_DELETE)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    await this.service.remove(
      id,
      toUserContext(actor),
      requestContext(request),
    );
    return null;
  }
}
