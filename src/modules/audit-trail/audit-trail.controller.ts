import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { Roles } from '../../common/decorators/roles.decorator';
import { ROLES } from '../../common/constants/role.constants';
import { ExportAuditTrailQueryDto } from './dto/export-audit-trail-query.dto';
import { GetAuditTrailQueryDto } from './dto/get-audit-trail-query.dto';
import { ListAuditTrailQueryDto } from './dto/list-audit-trail-query.dto';

@ApiTags('audit-trail')
@ApiBearerAuth()
@Controller('audit-trail')
@Roles(ROLES.SUPER_ADMIN)
@RequirePermissions(PERMISSIONS.AUDIT_TRAIL_VIEW)
export class AuditTrailController {
  constructor(private readonly activityLogService: ActivityLogService) {}

  @Get()
  findAll(@Query() query: ListAuditTrailQueryDto) {
    return this.activityLogService.findAll(query);
  }

  @Get('export')
  async exportExcel(
    @Query() query: ExportAuditTrailQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { file, headers } =
      await this.activityLogService.exportToExcel(query);
    res.set(headers);
    return file;
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: GetAuditTrailQueryDto) {
    return this.activityLogService.findByIdOrThrow(id, query.lang);
  }
}
