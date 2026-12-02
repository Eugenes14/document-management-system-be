import { PickType } from '@nestjs/swagger';
import { ListAuditTrailQueryDto } from './list-audit-trail-query.dto';

export class GetAuditTrailQueryDto extends PickType(ListAuditTrailQueryDto, [
  'lang',
] as const) {}
