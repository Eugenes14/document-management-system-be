import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUSES,
  type DocumentCategory,
  type DocumentStatus,
} from '../../../common/constants/document.constants';
import { IsCalendarDate } from './calendar-date.validator';
import { EmptyStringToNull, TrimString } from './transforms';

/**
 * `PATCH /documents/:id` body (JSON, spec section 12.4). Every field is optional and
 * only the ones actually present are touched.
 *
 * Two nulls carry meaning rather than "unset": `status: null` hands the status
 * back to the automatic rule, and `tanggalBerakhir: null` makes the document
 * open-ended.
 */
export class UpdateDocumentDto {
  @ApiPropertyOptional({ enum: DOCUMENT_CATEGORIES })
  @IsOptional()
  @IsIn(DOCUMENT_CATEGORIES)
  category?: DocumentCategory;

  @ApiPropertyOptional()
  @TrimString()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nama?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  counterPartyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  documentTypeId?: string;

  @ApiPropertyOptional()
  @TrimString()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nomor?: string;

  @ApiPropertyOptional({ nullable: true })
  @TrimString()
  @EmptyStringToNull()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  deskripsi?: string | null;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsCalendarDate()
  tanggalMulai?: string;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsCalendarDate()
  tanggalBerakhir?: string | null;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  directorateId?: string | null;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  divisionId?: string | null;

  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiPropertyOptional({ enum: DOCUMENT_STATUSES, nullable: true })
  @EmptyStringToNull()
  @IsOptional()
  @IsIn(DOCUMENT_STATUSES)
  status?: DocumentStatus | null;
}
