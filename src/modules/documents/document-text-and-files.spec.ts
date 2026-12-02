import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { documentStatusSql } from '../../common/constants/document.constants';
import { normalizeExtractedText } from '../content-extraction/text-normalizer';
import { buildContentDisposition } from './document-file.service';
import {
  buildOwnerUnit,
  renderSnippet,
  type DocumentRow,
} from './document.serializer';
import {
  normalizeOriginalName,
  validateUploadedFile,
} from './file-validation.util';
import { toLikePattern } from './sql-params.util';

const NUL = String.fromCharCode(0);
const BELL = String.fromCharCode(7);
const ALLOWED = ['pdf', 'docx', 'txt', 'jpg'];

describe('toLikePattern (R-90)', () => {
  it('escapes LIKE wildcards so they match literally', () => {
    expect(toLikePattern('50%')).toBe('%50\\%%');
    expect(toLikePattern('PKS_01')).toBe('%PKS\\_01%');
    expect(toLikePattern('a\\b')).toBe('%a\\\\b%');
  });
});

describe('renderSnippet (R-100)', () => {
  it('escapes document content before inserting highlight tags', () => {
    const headline = '<script>alert(1)</script> isi [[hl]]perjanjian[[/hl]]';

    expect(renderSnippet(headline)).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt; isi <mark>perjanjian</mark>',
    );
  });

  it('returns null when there is nothing to show', () => {
    expect(renderSnippet(null)).toBeNull();
  });
});

describe('normalizeExtractedText (spec section 10.4)', () => {
  it('strips NUL bytes that PostgreSQL would reject', () => {
    expect(normalizeExtractedText(`a${NUL}b`, 100)).toBe('ab');
  });

  it('drops control characters but keeps newlines and tabs', () => {
    expect(normalizeExtractedText(`a${BELL}b\nc`, 100)).toBe('ab\nc');
  });

  it('collapses runs of blank lines to at most two newlines', () => {
    expect(normalizeExtractedText('a\n\n\n\n\nb', 100)).toBe('a\n\nb');
  });

  it('truncates to the configured maximum', () => {
    expect(normalizeExtractedText('abcdef', 3)).toBe('abc');
  });
});

describe('buildContentDisposition (R-112)', () => {
  it('keeps a non-ASCII filename intact via filename*', () => {
    const header = buildContentDisposition(
      'attachment',
      'Perjanjian – Kerja Sama.pdf',
    );

    expect(header).toContain('attachment;');
    expect(header).toContain('filename="Perjanjian _ Kerja Sama.pdf"');
    expect(header).toContain(
      "filename*=UTF-8''Perjanjian%20%E2%80%93%20Kerja%20Sama.pdf",
    );
  });
});

describe('documentStatusSql (spec section 7)', () => {
  it('evaluates "today" in the configured timezone, not the session one', () => {
    const sql = documentStatusSql('d', 'Asia/Jakarta');

    expect(sql).toContain("now() AT TIME ZONE 'Asia/Jakarta'");
    expect(sql).not.toContain('CURRENT_DATE');
    // Still AKTIF on the end date itself; BERAKHIR only from the day after (R-50).
    expect(sql).toContain('d.tanggal_berakhir <');
  });
});

describe('buildOwnerUnit (spec section 12.2)', () => {
  const base = {
    directorate_id: null,
    directorate_name: null,
    division_id: null,
    division_name: null,
    division_directorate_id: null,
    division_directorate_name: null,
  } as unknown as DocumentRow;

  it('reports a division together with its parent directorate', () => {
    expect(
      buildOwnerUnit({
        ...base,
        division_id: 'dv',
        division_name: 'DIV A',
        division_directorate_id: 'dr',
        division_directorate_name: 'Kepatuhan',
      }),
    ).toEqual({
      type: 'DIVISI',
      id: 'dv',
      name: 'DIV A',
      directorate: { id: 'dr', name: 'Kepatuhan' },
    });
  });

  it('falls back to the bank itself for a BIS document with no PIC', () => {
    expect(buildOwnerUnit(base)).toEqual({
      type: 'BIS',
      id: null,
      name: 'Bank Index Selindo',
      directorate: null,
    });
  });
});

describe('normalizeOriginalName (R-67)', () => {
  it('re-decodes the latin1 name multer produces as UTF-8', () => {
    const asMulterSeesIt = Buffer.from(
      'Perjanjian – Kerja Sama.pdf',
      'utf8',
    ).toString('latin1');

    expect(normalizeOriginalName(asMulterSeesIt)).toBe(
      'Perjanjian – Kerja Sama.pdf',
    );
  });

  it('drops any directory part of the name', () => {
    expect(normalizeOriginalName('../../etc/passwd.txt')).toBe('passwd.txt');
    expect(normalizeOriginalName('C:\\temp\\evil.pdf')).toBe('evil.pdf');
  });
});

describe('validateUploadedFile (spec section 8.2)', () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'dms-spec-'));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function fileWith(name: string, bytes: Buffer) {
    const filePath = path.join(dir, name);
    await writeFile(filePath, bytes);

    return validateUploadedFile({
      originalName: name,
      filePath,
      size: bytes.length,
      allowedExtensions: ALLOWED,
      maxSizeBytes: 1024 * 1024,
    });
  }

  it('accepts a real PDF and records a checksum', async () => {
    const result = await fileWith('ok.pdf', Buffer.from('%PDF-1.7\n...'));

    expect(result.mimeType).toBe('application/pdf');
    expect(result.checksumSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects an executable disguised as a PDF', async () => {
    await expect(
      fileWith('invoice.pdf', Buffer.from('MZ\x90\x00 fake exe')),
    ).rejects.toMatchObject({ response: { code: 'FILE_TYPE_NOT_ALLOWED' } });
  });

  it('rejects a PDF extension whose content is something else', async () => {
    await expect(
      fileWith('picture.pdf', Buffer.from([0xff, 0xd8, 0xff, 0xe0])),
    ).rejects.toMatchObject({ response: { code: 'FILE_TYPE_NOT_ALLOWED' } });
  });

  it('accepts a DOCX that is detected as a plain zip container', async () => {
    const result = await fileWith(
      'kontrak.docx',
      Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]),
    );

    expect(result.mimeType).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
  });

  it('lets undetectable content through only for text extensions', async () => {
    await expect(
      fileWith('notes.txt', Buffer.from('hello world')),
    ).resolves.toMatchObject({ mimeType: 'text/plain' });

    await expect(
      fileWith('photo.jpg', Buffer.from('hello world')),
    ).rejects.toMatchObject({ response: { code: 'FILE_TYPE_NOT_ALLOWED' } });
  });

  it('rejects an extension outside the allow-list', async () => {
    await expect(
      fileWith('script.exe', Buffer.from('%PDF-')),
    ).rejects.toMatchObject({ response: { code: 'FILE_TYPE_NOT_ALLOWED' } });
  });
});
