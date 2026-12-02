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
import type { Request } from 'express';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { ROLES } from '../../common/constants/role.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { type AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import type { RequestContext } from '../documents/document-access.service';
import { toUserContext } from '../documents/user-context';
import { BranchService } from './branch.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { ListBranchesQueryDto } from './dto/list-branches-query.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

@Controller('branches')
export class BranchController {
  constructor(private readonly branchService: BranchService) {}

  @Post()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.BRANCHES_CREATE)
  create(
    @Body() dto: CreateBranchDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.branchService.create(
      dto,
      toUserContext(actor),
      requestContext(req),
    );
  }

  @Get()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.BRANCHES_VIEW)
  findAll(@Query() query: ListBranchesQueryDto) {
    return this.branchService.findAll(query);
  }

  /** Dropdown options for the document form and filters — any signed-in user. */
  @Get('all')
  findAllOptions() {
    return this.branchService.findAllOptions();
  }

  @Get(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.BRANCHES_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.branchService
      .findByIdOrThrow(id)
      .then((branch) => this.branchService.toResponse(branch));
  }

  @Put(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.BRANCHES_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.branchService.update(
      id,
      dto,
      toUserContext(actor),
      requestContext(req),
    );
  }

  @Delete(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.BRANCHES_DELETE)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.branchService.remove(
      id,
      toUserContext(actor),
      requestContext(req),
    );
  }
}
