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
import { CounterPartyService } from './counter-party.service';
import { CreateCounterPartyDto } from './dto/create-counter-party.dto';
import { ListCounterPartiesQueryDto } from './dto/list-counter-parties-query.dto';
import { UpdateCounterPartyDto } from './dto/update-counter-party.dto';

function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

@Controller('counter-parties')
export class CounterPartyController {
  constructor(private readonly counterPartyService: CounterPartyService) {}

  @Post()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.COUNTER_PARTIES_CREATE)
  create(
    @Body() dto: CreateCounterPartyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.counterPartyService.create(
      dto,
      toUserContext(actor),
      requestContext(req),
    );
  }

  @Get()
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.COUNTER_PARTIES_VIEW)
  findAll(@Query() query: ListCounterPartiesQueryDto) {
    return this.counterPartyService.findAll(query);
  }

  /** Dropdown options for the document form and filters — any signed-in user. */
  @Get('all')
  findAllOptions() {
    return this.counterPartyService.findAllOptions();
  }

  @Get(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.COUNTER_PARTIES_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.counterPartyService
      .findByIdOrThrow(id)
      .then((counterParty) =>
        this.counterPartyService.toResponse(counterParty),
      );
  }

  @Put(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.COUNTER_PARTIES_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCounterPartyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.counterPartyService.update(
      id,
      dto,
      toUserContext(actor),
      requestContext(req),
    );
  }

  @Delete(':id')
  @Roles(ROLES.SUPER_ADMIN, ROLES.SEKRETARIS)
  @RequirePermissions(PERMISSIONS.COUNTER_PARTIES_DELETE)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.counterPartyService.remove(
      id,
      toUserContext(actor),
      requestContext(req),
    );
  }
}
