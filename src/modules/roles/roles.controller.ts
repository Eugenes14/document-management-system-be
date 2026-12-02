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
import { ROLES } from '../../common/constants/role.constants';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateRoleDto } from './dto/create-role.dto';
import { ListRolesQueryDto } from './dto/list-roles-query.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { RolesService } from './roles.service';

@ApiTags('roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Roles(ROLES.SUPER_ADMIN)
  @RequirePermissions(PERMISSIONS.ROLES_VIEW)
  findAll(@Query() query: ListRolesQueryDto) {
    return this.rolesService.findAll(query);
  }

  // Must be registered before `:id` or the literal segment is captured as one.
  @Get('all')
  findAllActive() {
    return this.rolesService.findAllActive();
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ROLES_VIEW)
  findOne(@Param('id') id: string) {
    return this.rolesService
      .findByIdOrThrow(id)
      .then((role) => this.rolesService.toResponse(role));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ROLES_CREATE)
  create(@Body() dto: CreateRoleDto) {
    return this.rolesService.create(dto);
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.ROLES_UPDATE)
  update(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.rolesService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.ROLES_DELETE)
  async remove(@Param('id') id: string) {
    await this.rolesService.remove(id);
    return null;
  }
}
