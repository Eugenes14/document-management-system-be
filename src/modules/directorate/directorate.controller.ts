import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Query,
  Req,
  Put,
} from '@nestjs/common';
import { DirectorateService } from './directorate.service';
import { CreateDirectorateDto } from './dto/create-directorate.dto';
import { UpdateDirectorateDto } from './dto/update-directorate.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { type AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { ListDirectoratesQueryDto } from './dto/list-directorates-query.dto';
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

@Controller('directorates')
export class DirectorateController {
  constructor(private readonly directorateService: DirectorateService) {}

  @Post()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIRECTORATE_CREATE)
  create(
    @Body() dto: CreateDirectorateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.directorateService.create(
      dto,
      toUserContext(actor),
      requestContext(req),
    );
  }

  @Get()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIRECTORATE_VIEW)
  findAll(@Query() query: ListDirectoratesQueryDto) {
    return this.directorateService.findAll(query);
  }

  @Get('all')
  findAllDirectorate() {
    return this.directorateService.findAllDirectorate();
  }

  @Get(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIRECTORATE_VIEW)
  findOne(@Param('id') id: string) {
    return this.directorateService
      .findByIdOrThrow(id)
      .then((user) => this.directorateService.toResponse(user));
  }

  @Put(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIRECTORATE_UPDATE)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDirectorateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.directorateService.update(
      id,
      dto,
      toUserContext(actor),
      requestContext(request),
    );
  }

  @Delete(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DIRECTORATE_DELETE)
  remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.directorateService.remove(
      id,
      toUserContext(actor),
      requestContext(request),
    );
  }
}
