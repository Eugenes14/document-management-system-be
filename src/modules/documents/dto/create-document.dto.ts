import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
 * `POST /documents` body (multipart/form-data, spec section 12.3). The file itself is
 * handled by the interceptor, not by this DTO.
 *
 * Which of `directorateId`/`divisionId`/`branchId` is required depends on `category`;
 * that cross-field rule is enforced in the service (and by a CHECK constraint
 * in the database) rather than here, so both paths report the same
 * `INVALID_OWNER_UNIT` code.
 */
export class CreateDocumentDto {
  @ApiProperty({ enum: DOCUMENT_CATEGORIES })
  @IsIn(DOCUMENT_CATEGORIES)
  category: DocumentCategory;

  @ApiProperty()
  @TrimString()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nama: string;

  @ApiProperty({ description: 'Counter party (formerly "penerbit").' })
  @IsUUID()
  counterPartyId: string;

  @ApiProperty()
  @IsUUID()
  documentTypeId: string;

  @ApiProperty()
  @TrimString()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nomor: string;

  @ApiPropertyOptional()
  @TrimString()
  @EmptyStringToNull()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  deskripsi?: string | null;

  @ApiPropertyOptional({ description: 'Defaults to today in WIB.' })
  @EmptyStringToNull()
  @IsOptional()
  @IsCalendarDate()
  tanggalMulai?: string | null;

  @ApiPropertyOptional({ description: 'Null means no end date.' })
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

  @ApiPropertyOptional({ description: 'Required for BRANCH documents.' })
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiPropertyOptional({
    enum: DOCUMENT_STATUSES,
    description: 'Omit to let the status follow tanggalBerakhir.',
  })
  @EmptyStringToNull()
  @IsOptional()
  @IsIn(DOCUMENT_STATUSES)
  status?: DocumentStatus | null;
}
