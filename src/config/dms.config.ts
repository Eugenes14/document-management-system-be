import { registerAs } from '@nestjs/config';
import * as os from 'node:os';

/** Allow-list used when `DMS_ALLOWED_EXTENSIONS` is not set (R-63). */
export const DEFAULT_DMS_ALLOWED_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'odt',
  'ods',
  'odp',
  'rtf',
  'txt',
  'csv',
  'jpg',
  'jpeg',
  'png',
  'tif',
  'tiff',
  'bmp',
  'gif',
  'webp',
];

function toInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default registerAs('dms', () => ({
  storageDir: process.env.DMS_STORAGE_DIR ?? './storage/documents',
  tmpDir: process.env.DMS_TMP_DIR ?? os.tmpdir(),
  maxFileSizeMb: toInt(process.env.DMS_MAX_FILE_SIZE_MB, 100),
  maxAttachments: toInt(process.env.DMS_MAX_ATTACHMENTS, 10),
  allowedExtensions: (
    process.env.DMS_ALLOWED_EXTENSIONS ??
    DEFAULT_DMS_ALLOWED_EXTENSIONS.join(',')
  )
    .split(',')
    .map((extension) => extension.trim().toLowerCase().replace(/^\./, ''))
    .filter(Boolean),
  timezone: process.env.APP_TIMEZONE ?? 'Asia/Jakarta',
  tika: {
    url: process.env.TIKA_URL ?? 'http://tika:9998',
    timeoutMs: toInt(process.env.TIKA_TIMEOUT_MS, 300_000),
    ocrLanguage: process.env.TIKA_OCR_LANGUAGE ?? 'ind+eng',
  },
  lifecycle: {
    enabled: (process.env.DOCUMENT_LIFECYCLE_ENABLED ?? 'true') !== 'false',
    pollIntervalMs: toInt(
      process.env.DOCUMENT_LIFECYCLE_POLL_INTERVAL_MS,
      3_600_000,
    ),
  },
  extraction: {
    enabled: (process.env.EXTRACTION_ENABLED ?? 'true') !== 'false',
    pollIntervalMs: toInt(process.env.EXTRACTION_POLL_INTERVAL_MS, 10_000),
    batchSize: toInt(process.env.EXTRACTION_BATCH_SIZE, 2),
    maxAttempts: toInt(process.env.EXTRACTION_MAX_ATTEMPTS, 3),
    stuckMinutes: toInt(process.env.EXTRACTION_STUCK_MINUTES, 15),
    maxChars: toInt(process.env.EXTRACTED_TEXT_MAX_CHARS, 2_000_000),
  },
}));

export interface DmsConfig {
  storageDir: string;
  tmpDir: string;
  maxFileSizeMb: number;
  /** Most attachments one request may carry (and one version may hold). */
  maxAttachments: number;
  allowedExtensions: string[];
  timezone: string;
  tika: {
    url: string;
    timeoutMs: number;
    ocrLanguage: string;
  };
  /** Auto-expire + H-30 reminders (`DocumentLifecycleWorker`). */
  lifecycle: {
    enabled: boolean;
    pollIntervalMs: number;
  };
  extraction: {
    enabled: boolean;
    pollIntervalMs: number;
    batchSize: number;
    maxAttempts: number;
    stuckMinutes: number;
    maxChars: number;
  };
}
