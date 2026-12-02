import { OmitType } from '@nestjs/swagger';
import { ListDocumentsQueryDto } from './list-documents-query.dto';

/**
 * `GET /documents/export` — the list filters and sort without paging, so the
 * spreadsheet holds exactly what the filtered table shows, across all pages.
 */
export class ExportDocumentsQueryDto extends OmitType(ListDocumentsQueryDto, [
  'page',
  'limit',
] as const) {}
