import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';

import { DivisionService } from './division.service';
import { CreateDivisionDto } from './dto/create-division.dto';
import { UpdateDivisionDto } from './dto/update-division.dto';
import { ListDivisionsQueryDto } from './dto/list-divisions-query.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { type AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { Roles } from '../../common/decorators/roles.decorator';
import { ROLES } from '../../common/constants/role.constants';
import type { RequestContext } from '../documents/document-access.service';
import type { Request } from 'express';
import { toUserContext } from '../documents/user-context';

function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

@Controller('divisions')
export class DivisionController {
  constructor(private readonly divisionService: DivisionService) {}

  @Post()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIVISIONS_CREATE)
  create(
    @Body() dto: CreateDivisionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.divisionService.create(
      dto,
      toUserContext(actor),
      requestContext(request),
    );
  }

  @Get()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIVISIONS_VIEW)
  findAll(@Query() query: ListDivisionsQueryDto) {
    return this.divisionService.findAll(query);
  }

  @Get('all')
  findAllDivision() {
    return this.divisionService.findAllDivision();
  }

  @Get(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIVISIONS_VIEW)
  findOne(@Param('id') id: string) {
    return this.divisionService
      .findByIdOrThrow(id)
      .then((division) => this.divisionService.toResponse(division));
  }

  @Put(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIVISIONS_UPDATE)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDivisionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.divisionService.update(
      id,
      dto,
      toUserContext(actor),
      requestContext(request),
    );
  }

  @Delete(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIVISIONS_DELETE)
  remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.divisionService.remove(
      id,
      toUserContext(actor),
      requestContext(request),
    );
  }
}
