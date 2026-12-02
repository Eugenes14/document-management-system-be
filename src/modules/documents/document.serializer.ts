import {
  isPreviewableMime,
  type DocumentCategory,
  type DocumentStatus,
  type DocumentStatusMode,
  type ExtractionStatus,
} from '../../common/constants/document.constants';
import type { DocumentAttachmentResponse } from './document-attachments.service';
import type { DocumentActions } from './document.policy';

/** One row exactly as the list/detail query returns it (spec section 11.5). */
export interface DocumentRow {
  id: string;
  category: DocumentCategory;
  nama: string;
  nomor: string;
  deskripsi: string | null;
  counter_party_id: string;
  counter_party_code: string;
  counter_party_name: string;
  branch_id: string | null;
  branch_name: string | null;
  tanggal_mulai: string;
  tanggal_berakhir: string | null;
  jenis_id: string;
  jenis_code: string;
  jenis_name: string;
  directorate_id: string | null;
  directorate_name: string | null;
  division_id: string | null;
  division_name: string | null;
  division_directorate_id: string | null;
  division_directorate_name: string | null;
  version_id: string;
  version_no: number;
  mime_type: string;
  size: string;
  extraction_status: ExtractionStatus;
  extraction_error: string | null;
  status: DocumentStatus;
  status_mode: DocumentStatusMode;
  /** Days until the expire date (negative once past); null without one. */
  days_to_expiry: number | null;
  created_at: Date;
  updated_at: Date;
  created_by_id?: string | null;
  created_by_name?: string | null;
  updated_by_id?: string | null;
  updated_by_name?: string | null;
}

export interface OwnerUnitPayload {
  type: DocumentCategory;
  id: string | null;
  name: string;
  directorate: { id: string; name: string } | null;
}

export interface DocumentResponse {
  no?: number;
  id: string;
  category: DocumentCategory;
  nama: string;
  counterParty: { id: string; code: string; name: string };
  jenis: { id: string; code: string; name: string };
  nomor: string;
  deskripsi: string | null;
  tanggalMulai: string;
  tanggalBerakhir: string | null;
  direktoratDivisi: OwnerUnitPayload;
  status: DocumentStatus;
  statusMode: DocumentStatusMode;
  daysToExpiry: number | null;
  currentVersion: {
    id: string;
    versionNo: number;
    mimeType: string;
    size: number;
    extractionStatus: ExtractionStatus;
    /** Why extraction failed, written for the person reading the UI. */
    extractionError: string | null;
    previewable: boolean;
    /** Other documents of the current version; filled on list responses. */
    attachments?: DocumentAttachmentResponse[];
  };
  contentSnippet?: string | null;
  actions: DocumentActions;
  createdBy?: { id: string; displayName: string } | null;
  updatedBy?: { id: string; displayName: string } | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * The Direktorat/Divisi column (spec section 12.2). A DIVISI document reports its
 * division plus the parent directorate it resolves to; a BIS document reports
 * whichever unit was named as PIC, or the bank itself when neither was. A
 * BRANCH document reports its branch.
 */
export function buildOwnerUnit(row: DocumentRow): OwnerUnitPayload {
  if (row.category === 'SHAREHOLDER') {
    return {
      type: 'SHAREHOLDER',
      id: null,
      name: 'Shareholder',
      directorate: null,
    };
  }

  if (row.branch_id) {
    return {
      type: 'BRANCH',
      id: row.branch_id,
      name: row.branch_name ?? '',
      directorate: null,
    };
  }

  if (row.division_id) {
    return {
      type: 'DIVISI',
      id: row.division_id,
      name: row.division_name ?? '',
      directorate: row.division_directorate_id
        ? {
            id: row.division_directorate_id,
            name: row.division_directorate_name ?? '',
          }
        : null,
    };
  }

  if (row.directorate_id) {
    const directorate = {
      id: row.directorate_id,
      name: row.directorate_name ?? '',
    };
    return {
      type: 'DIREKTORAT',
      id: directorate.id,
      name: directorate.name,
      directorate,
    };
  }

  return {
    type: 'BIS',
    id: null,
    name: 'Bank Index Selindo',
    directorate: null,
  };
}

export interface SerializeOptions {
  actions: DocumentActions;
  no?: number;
  snippet?: string | null;
  includeAuthors?: boolean;
  attachments?: DocumentAttachmentResponse[];
}

export function toDocumentResponse(
  row: DocumentRow,
  options: SerializeOptions,
): DocumentResponse {
  const response: DocumentResponse = {
    id: row.id,
    category: row.category,
    nama: row.nama,
    counterParty: {
      id: row.counter_party_id,
      code: row.counter_party_code,
      name: row.counter_party_name,
    },
    jenis: { id: row.jenis_id, code: row.jenis_code, name: row.jenis_name },
    nomor: row.nomor,
    deskripsi: row.deskripsi ?? null,
    tanggalMulai: row.tanggal_mulai,
    tanggalBerakhir: row.tanggal_berakhir,
    direktoratDivisi: buildOwnerUnit(row),
    status: row.status,
    statusMode: row.status_mode,
    daysToExpiry:
      row.days_to_expiry === null || row.days_to_expiry === undefined
        ? null
        : Number(row.days_to_expiry),
    currentVersion: {
      id: row.version_id,
      versionNo: Number(row.version_no),
      mimeType: row.mime_type,
      // bigint comes back from the driver as a string to avoid precision loss;
      // a file size fits a JS number comfortably.
      size: Number(row.size),
      extractionStatus: row.extraction_status,
      extractionError: row.extraction_error ?? null,
      previewable: isPreviewableMime(row.mime_type),
      ...(options.attachments !== undefined
        ? { attachments: options.attachments }
        : {}),
    },
    actions: options.actions,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };

  if (options.no !== undefined) response.no = options.no;
  if (options.snippet !== undefined) response.contentSnippet = options.snippet;

  if (options.includeAuthors) {
    response.createdBy = row.created_by_id
      ? { id: row.created_by_id, displayName: row.created_by_name ?? '' }
      : null;
    response.updatedBy = row.updated_by_id
      ? { id: row.updated_by_id, displayName: row.updated_by_name ?? '' }
      : null;
  }

  return response;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Turns a `ts_headline` fragment into safe HTML with `<mark>` around the hits.
 *
 * Order matters and is the whole point (R-100): document contents routinely
 * contain angle brackets, so the text is escaped first and only then are our
 * own `[[hl]]` markers swapped for real tags. Substituting the tags first
 * would let a document's own markup survive escaping and execute in the
 * dashboard.
 */
export function renderSnippet(headline: string | null): string | null {
  if (!headline) return null;

  const escaped = headline.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

  return escaped
    .replace(/\[\[hl\]\]/g, '<mark>')
    .replace(/\[\[\/hl\]\]/g, '</mark>');
}
