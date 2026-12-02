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

import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { type AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { Roles } from '../../common/decorators/roles.decorator';
import { ROLES } from '../../common/constants/role.constants';
import { CreateDocumentTypeDto } from './dto/create-document-type.dto';
import { ListDocumentTypesQueryDto } from './dto/list-document-type-query.dto';
import { UpdateDocumentTypeDto } from './dto/update-document-type.dto';
import { DocumentTypeService } from './document-types.service';
import type { RequestContext } from '../documents/document-access.service';
import type { Request } from 'express';
import { toUserContext } from '../documents/user-context';

function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

@Controller('document-types')
export class DocumentTypesController {
  constructor(private readonly documentTypesService: DocumentTypeService) {}

  @Post()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DOCUMENT_TYPE_CREATE)
  create(
    @Body() dto: CreateDocumentTypeDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.documentTypesService.create(
      dto,
      toUserContext(actor),
      requestContext(request),
    );
  }

  @Get()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DOCUMENT_TYPE_VIEW)
  findAll(@Query() query: ListDocumentTypesQueryDto) {
    return this.documentTypesService.findAll(query);
  }

  @Get(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DOCUMENT_TYPE_VIEW)
  findOne(@Param('id') id: string) {
    return this.documentTypesService
      .findByIdOrThrow(id)
      .then((documentType) =>
        this.documentTypesService.toResponse(documentType),
      );
  }

  @Put(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DOCUMENT_TYPE_UPDATE)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDocumentTypeDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.documentTypesService.update(
      id,
      dto,
      toUserContext(actor),
      requestContext(request),
    );
  }

  @Delete(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.DOCUMENT_TYPE_DELETE)
  remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.documentTypesService.remove(
      id,
      toUserContext(actor),
      requestContext(request),
    );
  }
}
