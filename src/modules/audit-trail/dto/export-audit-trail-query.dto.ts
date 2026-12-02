import { OmitType } from '@nestjs/swagger';
import { ListAuditTrailQueryDto } from './list-audit-trail-query.dto';

export class ExportAuditTrailQueryDto extends OmitType(ListAuditTrailQueryDto, [
  'page',
  'pageSize',
] as const) {}
