import { Injectable, Logger, StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { DOCUMENT_ERROR } from '../../common/constants/document.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import type { DmsConfig } from '../../config/dms.config';
import {
  buildStorageKey,
  DocumentStorageService,
} from '../storage/document-storage.service';
import {
  validateUploadedFile,
  type ValidatedFile,
} from './file-validation.util';

export interface AcceptedFile extends ValidatedFile {
  storageKey: string;
}

/** Whatever has bytes in storage: a version file or an attachment. */
export interface StoredFile {
  id: string;
  storageKey: string;
  mimeType: string;
  size: string;
  originalName: string;
}

export interface StreamedFile {
  file: StreamableFile;
  headers: Record<string, string>;
}

/**
 * Everything between "multer wrote a temp file" and "the bytes are where they
 * belong", shared by the first upload and every later version so the two can
 * never validate differently (R-73).
 */
@Injectable()
export class DocumentFileService {
  private readonly logger = new Logger(DocumentFileService.name);
  private readonly dms: DmsConfig;

  constructor(
    private readonly storage: DocumentStorageService,
    configService: ConfigService,
  ) {
    this.dms = configService.getOrThrow<DmsConfig>('dms');
  }

  requireFile(file?: Express.Multer.File): Express.Multer.File {
    if (!file) {
      throw new AppException(
        'A file is required.',
        HttpStatus.BAD_REQUEST,
        DOCUMENT_ERROR.FILE_REQUIRED,
      );
    }

    return file;
  }

  /**
   * Validates the temp file and moves it to its final key. The key is derived
   * from the id the caller already generated, so the row and the bytes agree
   * even though the row is not written until the transaction runs.
   */
  async accept(
    file: Express.Multer.File,
    id: string,
    keyFor: (id: string) => string = buildStorageKey,
  ): Promise<AcceptedFile> {
    const validated = await validateUploadedFile({
      originalName: file.originalname,
      filePath: file.path,
      size: file.size,
      allowedExtensions: this.dms.allowedExtensions,
      maxSizeBytes: this.dms.maxFileSizeMb * 1024 * 1024,
    });

    const storageKey = keyFor(id);
    await this.storage.save(file.path, storageKey);

    return { ...validated, storageKey };
  }

  /**
   * Undoes `accept` when the database transaction that was going to reference
   * the file fails — otherwise a rolled-back upload leaves an orphan on disk
   * that nothing will ever point at or clean up (spec section 8.3 step 10).
   */
  async discard(storageKey: string): Promise<void> {
    await this.storage.remove(storageKey);
  }

  /**
   * `accept` for several files at once, all or nothing: if one is rejected the
   * ones already moved into storage are removed again before the error
   * propagates.
   */
  async acceptMany(
    files: Express.Multer.File[],
    keyFor: (id: string) => string,
  ): Promise<(AcceptedFile & { id: string })[]> {
    const accepted: (AcceptedFile & { id: string })[] = [];

    try {
      for (const file of files) {
        const id = randomUUID();
        accepted.push({ ...(await this.accept(file, id, keyFor)), id });
      }
    } catch (error) {
      await this.discardMany(accepted.map((item) => item.storageKey));
      throw error;
    }

    return accepted;
  }

  async discardMany(storageKeys: string[]): Promise<void> {
    await Promise.all(storageKeys.map((key) => this.storage.remove(key)));
  }

  async removeTemps(files: Express.Multer.File[]): Promise<void> {
    await Promise.all(files.map((file) => this.removeTemp(file)));
  }

  /** Best-effort temp cleanup; a leftover temp file must not fail a request. */
  async removeTemp(file?: Express.Multer.File): Promise<void> {
    if (!file?.path) return;

    try {
      await unlink(file.path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      this.logger.warn(`Could not remove temp upload ${file.path}`);
    }
  }

  /**
   * Streams straight off disk rather than buffering the file in memory
   * (R-111) — a 100 MB download must not cost 100 MB of heap per request.
   */
  async stream(
    stored: StoredFile,
    disposition: 'inline' | 'attachment',
  ): Promise<StreamedFile> {
    if (!(await this.storage.exists(stored.storageKey))) {
      this.logger.error(
        `Storage key ${stored.storageKey} is missing for file ${stored.id}`,
      );

      throw new AppException(
        'The stored file could not be found.',
        HttpStatus.INTERNAL_SERVER_ERROR,
        DOCUMENT_ERROR.FILE_MISSING,
      );
    }

    return {
      file: new StreamableFile(this.storage.openReadStream(stored.storageKey)),
      headers: {
        'Content-Type': stored.mimeType,
        'Content-Length': String(stored.size),
        'Content-Disposition': buildContentDisposition(
          disposition,
          stored.originalName,
        ),
        // The stored type was derived from the file's own bytes, so there is
        // no reason to let a browser second-guess it — and every reason not to.
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    };
  }
}

/**
 * `filename` carries an ASCII-only fallback for old clients and `filename*`
 * the real UTF-8 name, so `Perjanjian – Kerja Sama.pdf` survives the round
 * trip with its en-dash intact (R-112).
 */
export function buildContentDisposition(
  disposition: 'inline' | 'attachment',
  originalName: string,
): string {
  const ascii = originalName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
  const encoded = encodeURIComponent(originalName);

  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
