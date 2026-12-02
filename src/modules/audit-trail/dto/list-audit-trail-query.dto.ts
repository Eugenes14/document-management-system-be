import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import type {
  ActivityResult,
  ActivityType,
} from '../../../common/activity/activity-log.entity';
import {
  ACTIVITY_LOCALES,
  type ActivityLocale,
} from '../../../common/activity/activity-i18n';

const ACTIVITY_TYPES: ActivityType[] = [
  'create',
  'update',
  'delete',
  'login',
  'view',
  'upload',
  'download',
  'send',
];

const ACTIVITY_RESULTS: ActivityResult[] = ['SUCCESS', 'DENIED', 'FAILED'];

export class ListAuditTrailQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(ACTIVITY_TYPES)
  type?: ActivityType;

  @IsOptional()
  @IsIn(ACTIVITY_RESULTS)
  result?: ActivityResult;

  @IsOptional()
  @IsUUID()
  actorId?: string;

  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @IsOptional()
  @IsDateString()
  dateTo?: string;

  /** Language of the action/target labels (and the export); English if absent. */
  @IsOptional()
  @IsIn(ACTIVITY_LOCALES)
  lang?: ActivityLocale;
}
