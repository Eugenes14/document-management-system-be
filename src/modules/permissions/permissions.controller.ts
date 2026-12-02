import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { ListPermissionsQueryDto } from './dto/list-permissions-query.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { PermissionsService } from './permissions.service';

@ApiTags('permissions')
@ApiBearerAuth()
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  findAll(@Query() query: ListPermissionsQueryDto) {
    return this.permissionsService.findAll(query);
  }

  // Must be registered before `:id` or the literal segment is captured as one.
  @Get('modules')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  findModules() {
    return this.permissionsService.findModules();
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_VIEW)
  findOne(@Param('id') id: string) {
    return this.permissionsService
      .findByIdOrThrow(id)
      .then((permission) => this.permissionsService.toResponse(permission));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PERMISSIONS_CREATE)
  create(@Body() dto: CreatePermissionDto) {
    return this.permissionsService.create(dto);
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_UPDATE)
  update(@Param('id') id: string, @Body() dto: UpdatePermissionDto) {
    return this.permissionsService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.PERMISSIONS_DELETE)
  async remove(@Param('id') id: string) {
    await this.permissionsService.remove(id);
    return null;
  }
}
