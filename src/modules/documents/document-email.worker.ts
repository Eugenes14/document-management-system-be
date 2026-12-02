import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import type { DatabaseConfig } from '../../config/database.config';
import type { MailConfig } from '../../config/mail.config';
import { MailerClient } from '../mail/mailer.client';
import { DocumentStorageService } from '../storage/document-storage.service';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

interface EmailJob {
  id: string;
  document_id: string;
  to_emails: string[];
  cc_emails: string[];
  reply_to_email: string;
  subject: string;
  body: string | null;
  attempts: number;
  ip_address: string | null;
  user_agent: string | null;
  requested_by: string;
  storage_key: string;
  mime_type: string;
  original_name: string;
  nama: string;
  nomor: string;
  username: string;
}

/** `error` is capped in the schema; never store a stack trace. */
const ERROR_MAX_LENGTH = 1000;

/**
 * Pulls pending rows off `document_email_deliveries` and hands them to
 * `MailerClient`. The table itself is the queue, exactly like
 * `ExtractionWorker` — no broker, `FOR UPDATE SKIP LOCKED` is what keeps two
 * application instances from sending the same email twice.
 *
 * Queuing the request never depends on SMTP being reachable: the API call
 * only inserts a `PENDING` row, and this worker is the only thing that talks
 * to the mail server.
 */
@Injectable()
export class DocumentEmailWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DocumentEmailWorker.name);
  private readonly mail: MailConfig;
  private readonly schema: string;
  private timer?: NodeJS.Timeout;
  private isRunning = false;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly mailer: MailerClient,
    private readonly storage: DocumentStorageService,
    private readonly activityLog: ActivityLogService,
    configService: ConfigService,
  ) {
    this.mail = configService.getOrThrow<MailConfig>('mail');
    this.schema = `"${configService.getOrThrow<DatabaseConfig>('database').schema}"`;
  }

  onModuleInit(): void {
    if (!this.mail.enabled) {
      this.logger.log('Mail delivery is disabled on this instance.');
      return;
    }

    this.timer = setInterval(() => {
      void this.tick();
    }, this.mail.delivery.pollIntervalMs);

    this.timer.unref();
    this.logger.log(
      `Mail delivery polling every ${this.mail.delivery.pollIntervalMs} ms.`,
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
        'Mail delivery poll failed.',
        error instanceof Error ? error.stack : undefined,
      );
    } finally {
      this.isRunning = false;
    }
  }

  private async claim(): Promise<EmailJob[]> {
    // For UPDATE, TypeORM's Postgres driver returns `[rows, rowCount]` rather
    // than the rows themselves.
    const [jobs] = await this.dataSource.query<[EmailJob[], number]>(
      `UPDATE ${this.schema}.document_email_deliveries d
       SET status = 'PROCESSING',
           attempts = d.attempts + 1,
           started_at = now(),
           updated_at = now()
       FROM ${this.schema}.document_versions v,
            ${this.schema}.documents doc,
            ${this.schema}.users u
       WHERE d.id IN (
         SELECT id FROM ${this.schema}.document_email_deliveries
         WHERE (
             status = 'PENDING'
             OR (status = 'PROCESSING'
                 AND started_at < now() - make_interval(mins => $1))
           )
           AND attempts < $2
         ORDER BY created_at
         LIMIT $3
         FOR UPDATE SKIP LOCKED
       )
         AND v.id = d.version_id
         AND doc.id = d.document_id
         AND u.id = d.requested_by
       RETURNING
         d.id, d.document_id, d.to_emails, d.cc_emails, d.reply_to_email, d.subject, d.body,
         d.attempts, d.ip_address, d.user_agent, d.requested_by,
         v.storage_key, v.mime_type, v.original_name,
         doc.nama, doc.nomor,
         u.username`,
      [
        this.mail.delivery.stuckMinutes,
        this.mail.delivery.maxAttempts,
        this.mail.delivery.batchSize,
      ],
    );

    return jobs;
  }

  /**
   * Sweeps rows the claim query can no longer pick up.
   *
   * `PENDING` at the attempt ceiling is the ordinary case. `PROCESSING` is the
   * one that used to hang forever: the reclaim branch only takes rows still
   * under the ceiling, so a worker that died mid-send — or a send whose result
   * could not be written — left the row untouchable in `PROCESSING`.
   */
  private async failExhausted(): Promise<void> {
    await this.dataSource.query(
      `UPDATE ${this.schema}.document_email_deliveries
       SET status = 'FAILED',
           error = coalesce(error, 'Gave up after repeated attempts to send this email.'),
           updated_at = now()
       WHERE attempts >= $1
         AND (
           status = 'PENDING'
           OR (status = 'PROCESSING'
               AND started_at < now() - make_interval(mins => $2))
         )`,
      [this.mail.delivery.maxAttempts, this.mail.delivery.stuckMinutes],
    );
  }

  private async process(job: EmailJob): Promise<void> {
    if (!(await this.storage.exists(job.storage_key))) {
      await this.finish(
        job,
        'FAILED',
        'The stored file could not be found, so the email was not sent.',
      );
      return;
    }

    const label = `${job.nama} (${job.nomor})`;
    const outcome = await this.mailer.send({
      to: job.to_emails,
      cc: job.cc_emails,
      replyTo: job.reply_to_email,
      subject: job.subject,
      text: job.body ?? `Please find "${label}" attached.`,
      attachments: [
        {
          filename: job.original_name,
          content: this.storage.openReadStream(job.storage_key),
          contentType: job.mime_type,
        },
      ],
    });

    switch (outcome.kind) {
      case 'SENT':
        await this.finish(job, 'SENT', null, outcome.messageId, label);
        return;

      case 'FAILED':
        await this.finish(job, 'FAILED', outcome.reason, null, label);
        return;

      case 'RETRY': {
        const exhausted = job.attempts >= this.mail.delivery.maxAttempts;

        await this.finish(
          job,
          exhausted ? 'FAILED' : 'PENDING',
          exhausted
            ? `Gave up after ${job.attempts} attempts. ${outcome.reason}`
            : outcome.reason,
          null,
          label,
        );
        return;
      }
    }
  }

  private async finish(
    job: EmailJob,
    status: 'SENT' | 'FAILED' | 'PENDING',
    error: string | null,
    messageId: string | null = null,
    label?: string,
  ): Promise<void> {
    // `sent_at` is decided here rather than with a CASE over $2: Postgres
    // deduces that parameter as varchar from `status = $2` and as text from a
    // comparison against a literal, then rejects the whole statement as
    // "inconsistent types deduced for parameter $2". That failure is caught by
    // the poll loop, so every row silently stayed PROCESSING even when its mail
    // had gone out.
    await this.dataSource.query(
      `UPDATE ${this.schema}.document_email_deliveries
       SET status = $2,
           error = $3,
           message_id = $4,
           sent_at = coalesce($5::timestamptz, sent_at),
           updated_at = now()
       WHERE id = $1`,
      [
        job.id,
        status,
        error?.slice(0, ERROR_MAX_LENGTH) ?? null,
        messageId,
        status === 'SENT' ? new Date() : null,
      ],
    );

    if (status === 'PENDING') return;

    await this.activityLog.logSafely({
      actor: job.username,
      actorId: job.requested_by,
      type: 'send',
      action:
        status === 'SENT'
          ? ACTIVITY_ACTION.documentEmailSent
          : ACTIVITY_ACTION.documentEmailFailed,
      target: label ? `: ${label}` : job.document_id,
      targetId: job.document_id,
      result: status === 'SENT' ? 'SUCCESS' : 'FAILED',
      ipAddress: job.ip_address,
      userAgent: job.user_agent,
      metadata: {
        deliveryId: job.id,
        to: job.to_emails,
        cc: job.cc_emails,
        error,
      },
    });
  }
}
