/**
 * Domain constants for the document module (DMS spec §5, §6, §7, §11, §14).
 * Anything that appears in more than one query or guard lives here so the two
 * copies can never drift apart.
 */

export const DOCUMENT_CATEGORY = {
  BIS: 'BIS',
  DIREKTORAT: 'DIREKTORAT',
  DIVISI: 'DIVISI',
  BRANCH: 'BRANCH',
  SHAREHOLDER: 'SHAREHOLDER',
} as const;

/**
 * Categories visible only to the secretary and to accounts holding the
 * matching per-user access flag (`users.can_view_*_documents`).
 */
export const RESTRICTED_DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'BRANCH',
  'SHAREHOLDER',
];

export type DocumentCategory =
  (typeof DOCUMENT_CATEGORY)[keyof typeof DOCUMENT_CATEGORY];

export const DOCUMENT_CATEGORIES: DocumentCategory[] =
  Object.values(DOCUMENT_CATEGORY);

export const DOCUMENT_STATUS = {
  AKTIF: 'AKTIF',
  BERAKHIR: 'BERAKHIR',
} as const;

export type DocumentStatus =
  (typeof DOCUMENT_STATUS)[keyof typeof DOCUMENT_STATUS];

export const DOCUMENT_STATUSES: DocumentStatus[] =
  Object.values(DOCUMENT_STATUS);

export type DocumentStatusMode = 'auto' | 'manual';

export const EXTRACTION_STATUS = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  DONE: 'DONE',
  FAILED: 'FAILED',
  NOT_APPLICABLE: 'NOT_APPLICABLE',
} as const;

export type ExtractionStatus =
  (typeof EXTRACTION_STATUS)[keyof typeof EXTRACTION_STATUS];

export const EXTRACTION_STATUSES: ExtractionStatus[] =
  Object.values(EXTRACTION_STATUS);

/**
 * The status rule as SQL. `documents.status` is stored (so it can be
 * reported and acted on), and this expression is what computes it: the
 * migration backfill and `DocumentLifecycleWorker` use it, and the service
 * applies the same rule in TypeScript (`computeDocumentStatus`) on every
 * write. "Today" is always evaluated in WIB, never the session timezone.
 */
export function documentStatusSql(
  alias = 'd',
  timezone = 'Asia/Jakarta',
): string {
  return `CASE
    WHEN ${alias}.status_mode = 'manual' THEN ${alias}.status_manual
    WHEN ${alias}.tanggal_berakhir IS NOT NULL
     AND ${alias}.tanggal_berakhir < (now() AT TIME ZONE '${timezone}')::date THEN 'BERAKHIR'
    ELSE 'AKTIF'
  END`;
}

/** `documentStatusSql` for one row in TypeScript; `today` is `YYYY-MM-DD` in WIB. */
export function computeDocumentStatus(
  statusMode: DocumentStatusMode,
  statusManual: DocumentStatus | null,
  tanggalBerakhir: string | null,
  today: string,
): DocumentStatus {
  if (statusMode === 'manual' && statusManual) return statusManual;
  if (tanggalBerakhir && tanggalBerakhir < today) return DOCUMENT_STATUS.BERAKHIR;
  return DOCUMENT_STATUS.AKTIF;
}

/** `sortBy` allow-list (§11.4). Anything outside it is rejected by the DTO. */
export const DOCUMENT_SORT_FIELDS = [
  'nama',
  'counterParty',
  'jenis',
  'nomor',
  'tanggalMulai',
  'tanggalBerakhir',
  'direktoratDivisi',
  'status',
  'createdAt',
  'relevance',
  'daysToExpiry',
] as const;

export type DocumentSortField = (typeof DOCUMENT_SORT_FIELDS)[number];

export const DOCUMENT_SEARCH_SCOPES = ['all', 'metadata', 'content'] as const;

export type DocumentSearchScope = (typeof DOCUMENT_SEARCH_SCOPES)[number];

/** Audit `action` values written to `activity_logs` (§13). */
export const DOCUMENT_AUDIT_ACTION = {
  UPLOAD: 'DOCUMENT_UPLOAD',
  VERSION_UPLOAD: 'DOCUMENT_VERSION_UPLOAD',
  VERSION_REPLACE: 'DOCUMENT_VERSION_REPLACE',
  ATTACHMENT_UPLOAD: 'DOCUMENT_ATTACHMENT_UPLOAD',
  ATTACHMENT_DELETE: 'DOCUMENT_ATTACHMENT_DELETE',
  ATTACHMENT_PREVIEW: 'DOCUMENT_ATTACHMENT_PREVIEW',
  ATTACHMENT_DOWNLOAD: 'DOCUMENT_ATTACHMENT_DOWNLOAD',
  EXPORT: 'DOCUMENT_EXPORT',
  EXPIRED: 'DOCUMENT_EXPIRED',
  METADATA_UPDATE: 'DOCUMENT_METADATA_UPDATE',
  MOVE: 'DOCUMENT_MOVE',
  DELETE: 'DOCUMENT_DELETE',
  VIEW: 'DOCUMENT_VIEW',
  PREVIEW: 'DOCUMENT_PREVIEW',
  DOWNLOAD: 'DOCUMENT_DOWNLOAD',
  PRINT: 'DOCUMENT_PRINT',
  EXTRACTION_RETRY: 'DOCUMENT_EXTRACTION_RETRY',
  SEND_EMAIL: 'DOCUMENT_SEND_EMAIL',
  ACCESS_DENIED: 'ACCESS_DENIED',
} as const;

/** Cap on how many addresses one send may carry, per field (To and Cc). */
export const EMAIL_RECIPIENT_MAX = 20;

/** Machine-readable `code` on the error envelope (§14). */
export const DOCUMENT_ERROR = {
  VALIDATION: 'VALIDATION_ERROR',
  FILE_REQUIRED: 'FILE_REQUIRED',
  INVALID_OWNER_UNIT: 'INVALID_OWNER_UNIT',
  INVALID_DATE_RANGE: 'INVALID_DATE_RANGE',
  DOCUMENT_TYPE_INACTIVE: 'DOCUMENT_TYPE_INACTIVE',
  UNIT_NOT_FOUND: 'UNIT_NOT_FOUND',
  FORBIDDEN: 'FORBIDDEN',
  DOCUMENT_NOT_FOUND: 'DOCUMENT_NOT_FOUND',
  VERSION_NOT_FOUND: 'VERSION_NOT_FOUND',
  ATTACHMENT_NOT_FOUND: 'ATTACHMENT_NOT_FOUND',
  TOO_MANY_ATTACHMENTS: 'TOO_MANY_ATTACHMENTS',
  COUNTER_PARTY_NOT_FOUND: 'COUNTER_PARTY_NOT_FOUND',
  EXTRACTION_NOT_RETRYABLE: 'EXTRACTION_NOT_RETRYABLE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  FILE_TYPE_NOT_ALLOWED: 'FILE_TYPE_NOT_ALLOWED',
  PREVIEW_NOT_SUPPORTED: 'PREVIEW_NOT_SUPPORTED',
  FILE_MISSING: 'FILE_MISSING',
  DOCUMENT_TYPE_CODE_TAKEN: 'DOCUMENT_TYPE_CODE_TAKEN',
  DOCUMENT_TYPE_NOT_FOUND: 'DOCUMENT_TYPE_NOT_FOUND',
  EMAIL_DISABLED: 'EMAIL_DISABLED',
  EMAIL_ATTACHMENT_TOO_LARGE: 'EMAIL_ATTACHMENT_TOO_LARGE',
  EMAIL_DELIVERY_NOT_FOUND: 'EMAIL_DELIVERY_NOT_FOUND',
} as const;

/**
 * Browsers can render these inline; everything else is download-only (R-110).
 * TIFF is deliberately absent — no mainstream browser displays it.
 */
export function isPreviewableMime(mimeType: string): boolean {
  if (mimeType === 'application/pdf') return true;
  return mimeType.startsWith('image/') && mimeType !== 'image/tiff';
}
