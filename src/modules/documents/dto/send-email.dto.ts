import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { EMAIL_RECIPIENT_MAX } from '../../../common/constants/document.constants';
import { EmptyStringToNull, TrimString, TrimStringArray } from './transforms';

/** `POST /documents/:id/send-email` body. `replyTo` is never accepted here — it is always the caller's own email (R-*, see plan). */
export class SendDocumentEmailDto {
  @ApiProperty({ type: [String], example: ['example@bankindex.co.id'] })
  @TrimStringArray()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(EMAIL_RECIPIENT_MAX)
  @IsEmail({}, { each: true })
  to: string[];

  /** Cc recipients receive the attachment too. Any email domain is accepted. */
  @ApiPropertyOptional({ type: [String], example: ['atasan@bankindex.co.id'] })
  @TrimStringArray()
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(EMAIL_RECIPIENT_MAX)
  @IsEmail({}, { each: true })
  cc?: string[];

  @ApiPropertyOptional({
    description: 'Defaults to the document name and number.',
  })
  @TrimString()
  @EmptyStringToNull()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  subject?: string | null;

  @ApiPropertyOptional({
    description: 'Optional message included in the email body.',
  })
  @TrimString()
  @EmptyStringToNull()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  message?: string | null;

  @ApiPropertyOptional({ description: 'Defaults to the current version.' })
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  versionId?: string;
}
