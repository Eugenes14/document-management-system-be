
import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { EXTRACTION_STATUS } from '../../common/constants/document.constants';
import type { DatabaseConfig } from '../../config/database.config';
import type { DmsConfig } from '../../config/dms.config';
import { DocumentStorageService } from '../storage/document-storage.service';
import { AiSearchService } from '../ai-search/ai-search.service';
import { TikaClient } from './tika.client';
import { normalizeExtractedText } from './text-normalizer';

interface ExtractionJob {
  id: string;
  storage_key: string;
  mime_type: string;
  extraction_attempts: number;
}

const ERROR_MAX_LENGTH = 1000;

@Injectable()
export class ExtractionWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExtractionWorker.name);
  private readonly dms: DmsConfig;
  private readonly schema: string;
  private timer?: NodeJS.Timeout;
  private isRunning = false;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly tika: TikaClient,
    private readonly storage: DocumentStorageService,
    private readonly aiSearch: AiSearchService,
    configService: ConfigService,
  ) {
    this.dms = configService.getOrThrow<DmsConfig>('dms');
    this.schema = `"${configService.getOrThrow<DatabaseConfig>('database').schema}"`;
  }

  onModuleInit(): void {
    if (!this.dms.extraction.enabled) {
      this.logger.log('Content extraction is disabled on this instance.');
      return;
    }

    this.timer = setInterval(() => {
      void this.tick();
    }, this.dms.extraction.pollIntervalMs);

    this.timer.unref();
    this.logger.log(
      `Content extraction polling every ${this.dms.extraction.pollIntervalMs} ms.`,
    );
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      await this.failExhausted();
      const jobs = await this.claim();

      for (const job of jobs) {
        await this.process(job);
      }
    } catch (error) {
      this.logger.error(
        'Extraction poll failed.',
        error instanceof Error ? error.stack : undefined,
      );
    } finally {
      this.isRunning = false;
    }
  }

  private async claim(): Promise<ExtractionJob[]> {
    const [jobs] = await this.dataSource.query<[ExtractionJob[], number]>(
      `UPDATE ${this.schema}.document_versions v
       SET extraction_status = 'PROCESSING',
           extraction_attempts = v.extraction_attempts + 1,
           extraction_started_at = now(),
           updated_at = now()
       WHERE v.id IN (
         SELECT id FROM ${this.schema}.document_versions
         WHERE (
             extraction_status = 'PENDING'
             OR (extraction_status = 'PROCESSING'
                 AND extraction_started_at < now() - make_interval(mins => $1))
           )
           AND extraction_attempts < $2
         ORDER BY created_at
         LIMIT $3
         FOR UPDATE SKIP LOCKED
       )
       RETURNING v.id, v.storage_key, v.mime_type, v.extraction_attempts`,
      [
        this.dms.extraction.stuckMinutes,
        this.dms.extraction.maxAttempts,
        this.dms.extraction.batchSize,
      ],
    );

    return jobs;
  }

  private async failExhausted(): Promise<void> {
    await this.dataSource.query(
      `UPDATE ${this.schema}.document_versions
       SET extraction_status = 'FAILED',
           extraction_error = coalesce(extraction_error, 'Gave up after repeated attempts to extract text.'),
           updated_at = now()
       WHERE extraction_status = 'PENDING' AND extraction_attempts >= $1`,
      [this.dms.extraction.maxAttempts],
    );
  }

  private async process(job: ExtractionJob): Promise<void> {
    if (!(await this.storage.exists(job.storage_key))) {
      await this.finish(
        job,
        EXTRACTION_STATUS.FAILED,
        'The stored file could not be found, so there was nothing to read.',
      );
      return;
    }

    const outcome = await this.tika.extract(
      this.storage.openReadStream(job.storage_key),
      job.mime_type,
    );

    switch (outcome.kind) {
      case 'DONE': {
        const text = normalizeExtractedText(
          outcome.text,
          this.dms.extraction.maxChars,
        );

        if (text.length === 0) {
          await this.finish(
            job,
            EXTRACTION_STATUS.FAILED,
            'No readable text was found in this file. It may be a blank page, an image without writing, or a scan too unclear for OCR.',
          );
          return;
        }

        const updated = await this.dataSource.query(
          `UPDATE ${this.schema}.document_versions
           SET extracted_text = $2,
               extraction_status = 'DONE',
               extracted_at = now(),
               extraction_error = NULL,
               updated_at = now()
           WHERE id = $1 AND storage_key = $3
           RETURNING document_id`,
          [job.id, text, job.storage_key],
        );

        // Index only if this extraction result still belongs to the current
        // storage key. A replaced file must not index stale content.
        if (updated.length > 0) {
          try {
            const documentId = updated[0].document_id as string;

            await this.aiSearch.indexText(documentId, job.id, text);

            this.logger.log(
              `AI indexing completed for document ${documentId}, version ${job.id}.`,
            );
          } catch (error) {
            // Extraction remains successful if AI services are unavailable.
            this.logger.error(
              `AI indexing failed for version ${job.id}. Extraction remains successful.`,
              error instanceof Error ? error.stack : undefined,
            );
          }
        }

        return;
      }

      case 'NOT_APPLICABLE':
        await this.finish(
          job,
          EXTRACTION_STATUS.NOT_APPLICABLE,
          outcome.reason,
        );
        return;

      case 'FAILED':
        await this.finish(job, EXTRACTION_STATUS.FAILED, outcome.reason);
        return;

      case 'RETRY': {
        const exhausted =
          job.extraction_attempts >= this.dms.extraction.maxAttempts;

        await this.finish(
          job,
          exhausted ? EXTRACTION_STATUS.FAILED : EXTRACTION_STATUS.PENDING,
          exhausted
            ? `Gave up after ${job.extraction_attempts} attempts. ${outcome.reason}`
            : outcome.reason,
        );
        return;
      }
    }
  }

  private async finish(
    job: ExtractionJob,
    status: string,
    error: string,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE ${this.schema}.document_versions
       SET extraction_status = $2, extraction_error = $3, updated_at = now()
       WHERE id = $1 AND storage_key = $4`,
      [job.id, status, error.slice(0, ERROR_MAX_LENGTH), job.storage_key],
    );
  }
}
