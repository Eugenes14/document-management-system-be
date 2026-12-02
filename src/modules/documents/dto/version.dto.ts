import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { EmptyStringToNull, TrimString } from './transforms';

/** `POST /documents/:id/versions` — the file arrives via the interceptor. */
export class UploadVersionDto {
  @ApiPropertyOptional({ description: 'What changed in this version.' })
  @TrimString()
  @EmptyStringToNull()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

/** Shared `?versionId=` for preview and download (R-75). */
export class VersionQueryDto {
  @ApiPropertyOptional({ description: 'Defaults to the current version.' })
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  versionId?: string;
}

/** `POST /documents/:id/print-log` body (R-114). */
export class PrintLogDto {
  @ApiPropertyOptional()
  @EmptyStringToNull()
  @IsOptional()
  @IsUUID()
  versionId?: string;
}
