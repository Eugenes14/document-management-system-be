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
import { ROLES } from '../../common/constants/role.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(ROLES.SUPER_ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_VIEW)
  findAll(@Query() query: ListUsersQueryDto) {
    return this.usersService.findAll(query);
  }

  @Get('all')
  findAllActive() {
    return this.usersService.findAllActive();
  }

  @Get(':id')
  @Roles(ROLES.SUPER_ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_VIEW)
  findOne(@Param('id') id: string) {
    return this.usersService.findOneResponse(id);
  }

  @Post()
  @Roles(ROLES.SUPER_ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_CREATE)
  create(@Body() dto: CreateUserDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.usersService.create(dto, {
      id: actor.sub,
      username: actor.username,
    });
  }

  @Put(':id')
  @Roles(ROLES.SUPER_ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_UPDATE)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.update(id, dto, {
      id: actor.sub,
      username: actor.username,
    });
  }

  @Put(':id/status')
  @Roles(ROLES.SUPER_ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_UPDATE)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.updateStatus(id, dto, actor.username);
  }

  @Delete(':id')
  @Roles(ROLES.SUPER_ADMIN)
  @RequirePermissions(PERMISSIONS.USERS_DELETE)
  async remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    await this.usersService.remove(id, actor.username);
    return null;
  }
}
