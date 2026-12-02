import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import * as path from 'node:path';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { DOCUMENT_ERROR } from '../../common/constants/document.constants';
import { AppException } from '../../common/exceptions/app.exception';

/**
 * Magic-byte detection for the DMS allow-list (R-64).
 *
 * Deliberately hand-rolled instead of pulling in `file-type`: every release
 * from v17 on is ESM-only and fails under NestJS's CommonJS build with
 * ERR_REQUIRE_ESM (R-65), and pinning the last CJS release (16.5.4) would
 * clash with the v22 copy already in the dependency tree. The signatures
 * below cover exactly the formats the allow-list accepts, plus the executable
 * formats that must be rejected.
 */
const SIGNATURE_BYTES_TO_READ = 4096;

interface Signature {
  mime: string;
  bytes: number[];
  /** Extra check for container formats whose leading bytes are ambiguous. */
  verify?: (head: Buffer) => boolean;
}

const SIGNATURES: Signature[] = [
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  {
    mime: 'application/x-cfb',
    bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1],
  },
  { mime: 'application/zip', bytes: [0x50, 0x4b, 0x03, 0x04] },
  { mime: 'application/zip', bytes: [0x50, 0x4b, 0x05, 0x06] },
  { mime: 'application/zip', bytes: [0x50, 0x4b, 0x07, 0x08] },
  { mime: 'application/rtf', bytes: [0x7b, 0x5c, 0x72, 0x74, 0x66] },
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  {
    mime: 'image/png',
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
  { mime: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38, 0x37, 0x61] },
  { mime: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61] },
  { mime: 'image/bmp', bytes: [0x42, 0x4d] },
  { mime: 'image/tiff', bytes: [0x49, 0x49, 0x2a, 0x00] },
  { mime: 'image/tiff', bytes: [0x4d, 0x4d, 0x00, 0x2a] },
  {
    mime: 'image/webp',
    bytes: [0x52, 0x49, 0x46, 0x46],
    verify: (head) =>
      head.length >= 12 && head.subarray(8, 12).toString('ascii') === 'WEBP',
  },
  // Rejected on sight, whatever the extension claims.
  { mime: 'application/x-msdownload', bytes: [0x4d, 0x5a] },
  { mime: 'application/x-elf', bytes: [0x7f, 0x45, 0x4c, 0x46] },
  { mime: 'application/x-sh', bytes: [0x23, 0x21] },
  { mime: 'application/java-vm', bytes: [0xca, 0xfe, 0xba, 0xbe] },
  { mime: 'application/x-mach-binary', bytes: [0xfe, 0xed, 0xfa, 0xce] },
  { mime: 'application/x-mach-binary', bytes: [0xfe, 0xed, 0xfa, 0xcf] },
  { mime: 'application/x-mach-binary', bytes: [0xcf, 0xfa, 0xed, 0xfe] },
];

const EXECUTABLE_MIMES = new Set([
  'application/x-msdownload',
  'application/x-elf',
  'application/x-sh',
  'application/java-vm',
  'application/x-mach-binary',
]);

/** Which detected type each allowed extension may legitimately carry. */
const EXTENSION_EXPECTATIONS: Record<string, string[]> = {
  pdf: ['application/pdf'],
  doc: ['application/x-cfb'],
  xls: ['application/x-cfb'],
  ppt: ['application/x-cfb'],
  docx: ['application/zip'],
  xlsx: ['application/zip'],
  pptx: ['application/zip'],
  odt: ['application/zip'],
  ods: ['application/zip'],
  odp: ['application/zip'],
  rtf: ['application/rtf'],
  txt: [],
  csv: [],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  tif: ['image/tiff'],
  tiff: ['image/tiff'],
  bmp: ['image/bmp'],
  gif: ['image/gif'],
  webp: ['image/webp'],
};

/** Only these may legitimately come back undetected (R-64). */
const TEXT_EXTENSIONS = new Set(['txt', 'csv']);

/**
 * The type finally stored and served back. Magic bytes cannot tell a .docx
 * from an .xlsx — both are plain zip — so the canonical type comes from the
 * extension, which by this point has already been cross-checked against those
 * bytes. The client's own `Content-Type` header is never consulted (R-66).
 */
const EXTENSION_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  xls: 'application/vnd.ms-excel',
  ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
  rtf: 'application/rtf',
  txt: 'text/plain',
  csv: 'text/csv',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  bmp: 'image/bmp',
  gif: 'image/gif',
  webp: 'image/webp',
};

export interface ValidatedFile {
  originalName: string;
  extension: string;
  mimeType: string;
  size: number;
  checksumSha256: string;
}

/**
 * Multer decodes `originalname` as latin1, which turns any non-ASCII filename
 * into mojibake (R-67). Re-decode as UTF-8, then drop any directory part and
 * control characters so the name can never influence where the file lands or
 * what a `Content-Disposition` header means.
 */
export function normalizeOriginalName(raw: string): string {
  const utf8 = Buffer.from(raw, 'latin1').toString('utf8');
  const withoutPath = path.basename(utf8.replace(/\\/g, '/'));
  // eslint-disable-next-line no-control-regex
  const cleaned = withoutPath.replace(/[\x00-\x1f\x7f]/g, '').trim();

  return (cleaned || 'file').slice(0, 500);
}

export function extensionOf(originalName: string): string {
  return path.extname(originalName).replace(/^\./, '').toLowerCase();
}

/** Reads only the header — never the whole file, which may be hundreds of MB. */
export async function detectMimeFromFile(
  filePath: string,
): Promise<string | undefined> {
  const handle = await open(filePath, 'r');

  try {
    const buffer = Buffer.alloc(SIGNATURE_BYTES_TO_READ);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const head = buffer.subarray(0, bytesRead);

    for (const signature of SIGNATURES) {
      if (head.length < signature.bytes.length) continue;

      const matches = signature.bytes.every(
        (byte, index) => head[index] === byte,
      );

      if (matches && (signature.verify?.(head) ?? true)) return signature.mime;
    }

    return undefined;
  } finally {
    await handle.close();
  }
}

export async function sha256OfFile(filePath: string): Promise<string> {
  const hash = createHash('sha256');

  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve());
  });

  return hash.digest('hex');
}

export interface ValidateFileOptions {
  originalName: string;
  filePath: string;
  size: number;
  allowedExtensions: string[];
  maxSizeBytes: number;
}

/**
 * Runs every file check from spec section 8.2 in order and returns the metadata
 * the version row needs. Throws with the spec's error codes so the client can
 * tell "too big" from "wrong type" without parsing prose.
 */
export async function validateUploadedFile(
  options: ValidateFileOptions,
): Promise<ValidatedFile> {
  const originalName = normalizeOriginalName(options.originalName);
  const extension = extensionOf(originalName);

  if (options.size > options.maxSizeBytes) {
    const limitMb = Math.round(options.maxSizeBytes / (1024 * 1024));
    throw new AppException(
      `File is larger than the ${limitMb} MB limit.`,
      HttpStatus.REQUEST_TOO_LONG,
      DOCUMENT_ERROR.FILE_TOO_LARGE,
    );
  }

  if (!extension || !options.allowedExtensions.includes(extension)) {
    throw new AppException(
      `Files of type ".${extension || 'unknown'}" are not accepted.`,
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      DOCUMENT_ERROR.FILE_TYPE_NOT_ALLOWED,
    );
  }

  const detected = await detectMimeFromFile(options.filePath);

  if (detected && EXECUTABLE_MIMES.has(detected)) {
    throw new AppException(
      'That file looks like a program, not a document.',
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      DOCUMENT_ERROR.FILE_TYPE_NOT_ALLOWED,
    );
  }

  const mismatch = detected
    ? !(EXTENSION_EXPECTATIONS[extension] ?? []).includes(detected) &&
      (EXTENSION_EXPECTATIONS[extension] ?? []).length > 0
    : !TEXT_EXTENSIONS.has(extension);

  if (mismatch) {
    throw new AppException(
      `The contents of this file do not match a ".${extension}" file.`,
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      DOCUMENT_ERROR.FILE_TYPE_NOT_ALLOWED,
    );
  }

  return {
    originalName,
    extension,
    mimeType:
      EXTENSION_MIME[extension] ?? detected ?? 'application/octet-stream',
    size: options.size,
    checksumSha256: await sha256OfFile(options.filePath),
  };
}
