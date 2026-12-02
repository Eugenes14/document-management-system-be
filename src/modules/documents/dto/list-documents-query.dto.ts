import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_SEARCH_SCOPES,
  DOCUMENT_SORT_FIELDS,
  DOCUMENT_STATUSES,
  EXTRACTION_STATUSES,
  type DocumentCategory,
  type DocumentSearchScope,
  type DocumentSortField,
  type DocumentStatus,
  type ExtractionStatus,
} from '../../../common/constants/document.constants';
import { IsCalendarDate } from './calendar-date.validator';
import { EmptyStringToNull, TrimString } from './transforms';

export const DOCUMENT_LIST_DEFAULT_LIMIT = 25;
export const DOCUMENT_LIST_MAX_LIMIT = 100;

/** `GET /documents` query string (spec section 11.2). Filters combine with AND. */
export class ListDocumentsQueryDto {
  @ApiPropertyOptional({ description: 'Free-text search term.' })
  @TrimString()
  @EmptyStringToNull()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string | null;

  @ApiPropertyOptional({ enum: DOCUMENT_SEARCH_SCOPES, default: 'all' })
  @IsOptional()
  @IsIn(DOCUMENT_SEARCH_SCOPES)
  searchIn: DocumentSearchScope = 'all';

  @ApiPropertyOptional({ enum: DOCUMENT_CATEGORIES })
  @EmptyStringToNull()
  @IsOptional()
  @IsIn(DOCUMENT_CATEGORIES)
  category?: DocumentCategory;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  documentTypeId?: string;

  @ApiPropertyOptional({
    description:
      'Matches DIREKTORAT/BIS documents of that directorate and DIVISI documents of its divisions.',
  })
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  directorateId?: string;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  counterPartyId?: string;

  @ApiPropertyOptional({ enum: DOCUMENT_STATUSES })
  @EmptyStringToNull()
  @IsOptional()
  @IsIn(DOCUMENT_STATUSES)
  status?: DocumentStatus;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsCalendarDate()
  tanggalMulaiFrom?: string;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsCalendarDate()
  tanggalMulaiTo?: string;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsCalendarDate()
  tanggalBerakhirFrom?: string;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsCalendarDate()
  tanggalBerakhirTo?: string;

  @ApiPropertyOptional({ enum: EXTRACTION_STATUSES })
  @EmptyStringToNull()
  @IsOptional()
  @IsIn(EXTRACTION_STATUSES)
  extractionStatus?: ExtractionStatus;

  @ApiPropertyOptional({
    description:
      'Expiring report: active documents whose expire date is within the next N days.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  expiringWithinDays?: number;

  @ApiPropertyOptional({ enum: DOCUMENT_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(DOCUMENT_SORT_FIELDS)
  sortBy: DocumentSortField = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir: 'asc' | 'desc' = 'desc';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: DOCUMENT_LIST_DEFAULT_LIMIT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(DOCUMENT_LIST_MAX_LIMIT)
  limit: number = DOCUMENT_LIST_DEFAULT_LIMIT;
}
