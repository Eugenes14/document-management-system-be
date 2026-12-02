import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type QueryRunner } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import type { DatabaseConfig } from '../../config/database.config';
import type { DmsConfig } from '../../config/dms.config';
import type { MailConfig } from '../../config/mail.config';
import { EXPIRY_WINDOW_DAYS } from '../dashboard/dashboard-documents.service';
import { MailerClient } from '../mail/mailer.client';
import type { NotificationType } from '../notifications/entities/notification.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { DocumentScopeService } from './document-scope.service';
import type { ExpiryReminderKind } from './entities/document-expiry-reminder.entity';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

/** Arbitrary constant for `pg_try_advisory_lock`: one lifecycle run at a time. */
const LIFECYCLE_LOCK_KEY = 815_302_117;

interface RecipientRow {
  document_id: string;
  nama: string;
  nomor: string;
  tanggal_berakhir: string;
  days_left: number;
  user_id: string;
  email: string;
  display_name: string;
}

interface DigestLine {
  nama: string;
  nomor: string;
  tanggalBerakhir: string;
  daysLeft: number;
}

/**
 * Keeps stored document statuses current and sends expiry notices.
 *
 * Every tick (hourly by default; the work is idempotent, so the interval only
 * bounds how late a change lands):
 *  1. flips `auto` documents whose expire date has passed to BERAKHIR and
 *     tells everyone who can see them;
 *  2. sends the H-30 reminder for active documents expiring within
 *     `EXPIRY_WINDOW_DAYS` days, once per expire date.
 *
 * Recipients are exactly the users who can see the document
 * (`DocumentScopeService.audienceSql`). Each gets an in-app notification per
 * document and one digest email per run. Mail failures are logged and never
 * block the in-app notifications or the status change.
 *
 * `pg_try_advisory_lock` keeps concurrent instances from running a tick at
 * the same time; the `document_expiry_reminders` claim makes a repeat run a
 * no-op either way.
 */
@Injectable()
export class DocumentLifecycleWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DocumentLifecycleWorker.name);
  private readonly dms: DmsConfig;
  private readonly mail: MailConfig;
  private readonly schema: string;
  private timer?: NodeJS.Timeout;
  private startupTimer?: NodeJS.Timeout;
  private isRunning = false;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly scope: DocumentScopeService,
    private readonly notifications: NotificationsService,
    private readonly mailer: MailerClient,
    private readonly activityLog: ActivityLogService,
    configService: ConfigService,
  ) {
    this.dms = configService.getOrThrow<DmsConfig>('dms');
    this.mail = configService.getOrThrow<MailConfig>('mail');
    this.schema = `"${configService.getOrThrow<DatabaseConfig>('database').schema}"`;
  }

  onModuleInit(): void {
    if (!this.dms.lifecycle.enabled) {
      this.logger.log(
        'Document lifecycle worker is disabled on this instance.',
      );
      return;
    }

    // A first run shortly after boot, so a restart never waits a full interval.
    this.startupTimer = setTimeout(() => void this.tick(), 15_000);
    this.startupTimer.unref();

    this.timer = setInterval(() => {
      void this.tick();
    }, this.dms.lifecycle.pollIntervalMs);
    this.timer.unref();

    this.logger.log(
      `Document lifecycle running every ${this.dms.lifecycle.pollIntervalMs} ms.`,
    );
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.startupTimer) clearTimeout(this.startupTimer);
  }

  private get todaySql(): string {
    return `(now() AT TIME ZONE '${this.dms.timezone}')::date`;
  }

  async tick(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    const runner = this.dataSource.createQueryRunner();
    try {
      await runner.connect();
      const [{ locked }] = (await runner.query(
        'SELECT pg_try_advisory_lock($1) AS locked',
        [LIFECYCLE_LOCK_KEY],
      )) as { locked: boolean }[];
      if (!locked) return;

      try {
        const expired = await this.expireDocuments(runner);
        const reminded = await this.sendReminders(runner);

        if (expired > 0 || reminded > 0) {
          this.logger.log(
            `Lifecycle: ${expired} document(s) expired, ${reminded} reminder(s) sent.`,
          );
        }
      } finally {
        await runner.query('SELECT pg_advisory_unlock($1)', [
          LIFECYCLE_LOCK_KEY,
        ]);
      }
    } catch (error) {
      this.logger.error('Document lifecycle run failed', error as Error);
    } finally {
      await runner.release();
      this.isRunning = false;
    }
  }

  /** Step 1: AKTIF → BERAKHIR for `auto` documents past their expire date. */
  private async expireDocuments(runner: QueryRunner): Promise<number> {
    const expired = (await runner.query(
      `UPDATE ${this.schema}.documents
       SET status = 'BERAKHIR', updated_at = now()
       WHERE deleted_at IS NULL
         AND status_mode = 'auto'
         AND status = 'AKTIF'
         AND tanggal_berakhir < ${this.todaySql}
       RETURNING id, nama, nomor, to_char(tanggal_berakhir, 'YYYY-MM-DD') AS tanggal_berakhir`,
    )) as [
      { id: string; nama: string; nomor: string; tanggal_berakhir: string }[],
      number,
    ];

    // `UPDATE ... RETURNING` through a QueryRunner yields [rows, count].
    const rows = Array.isArray(expired[0]) ? expired[0] : [];

    for (const row of rows) {
      await this.activityLog.logSafely({
        actor: 'system',
        actorId: null,
        type: 'update',
        action: ACTIVITY_ACTION.documentExpired,
        target: `: ${row.nama} (${row.nomor})`,
        targetId: row.id,
        metadata: { tanggalBerakhir: row.tanggal_berakhir },
      });
    }

    await this.notify(
      runner,
      'EXPIRED',
      rows.map((row) => row.id),
    );
    return rows.length;
  }

  /** Step 2: H-30 reminder, once per document per expire date. */
  private async sendReminders(runner: QueryRunner): Promise<number> {
    const due = (await runner.query(
      `SELECT d.id
       FROM ${this.schema}.documents d
       WHERE d.deleted_at IS NULL
         AND d.status = 'AKTIF'
         AND d.tanggal_berakhir BETWEEN ${this.todaySql}
                                    AND ${this.todaySql} + $1::int`,
      [EXPIRY_WINDOW_DAYS],
    )) as { id: string }[];

    return this.notify(
      runner,
      'REMINDER_30',
      due.map((row) => row.id),
    );
  }

  /**
   * Claims the notice for each document (skipping ones already sent for this
   * expire date), then writes in-app notifications and sends one digest email
   * per recipient. Returns how many documents were newly notified.
   */
  private async notify(
    runner: QueryRunner,
    kind: ExpiryReminderKind,
    documentIds: string[],
  ): Promise<number> {
    if (documentIds.length === 0) return 0;

    const claimed = (await runner.query(
      `INSERT INTO ${this.schema}.document_expiry_reminders (document_id, tanggal_berakhir, kind)
       SELECT d.id, d.tanggal_berakhir, $2
       FROM ${this.schema}.documents d
       WHERE d.id = ANY($1::uuid[]) AND d.tanggal_berakhir IS NOT NULL
       ON CONFLICT (document_id, tanggal_berakhir, kind) DO NOTHING
       RETURNING document_id`,
      [documentIds, kind],
    )) as { document_id: string }[];

    const claimedIds = claimed.map((row) => row.document_id);
    if (claimedIds.length === 0) return 0;

    const recipients = (await runner.query(
      `SELECT d.id AS document_id, d.nama, d.nomor,
              to_char(d.tanggal_berakhir, 'YYYY-MM-DD') AS tanggal_berakhir,
              (d.tanggal_berakhir - ${this.todaySql})::int AS days_left,
              u.id AS user_id, u.email, u.display_name
       FROM ${this.schema}.documents d
       JOIN ${this.schema}.users u
         ON u.deleted_at IS NULL
        AND u.status = 'active'
        AND ${this.scope.audienceSql(this.schema, 'd', 'u')}
       WHERE d.id = ANY($1::uuid[])`,
      [claimedIds],
    )) as RecipientRow[];

    const type: NotificationType =
      kind === 'EXPIRED' ? 'DOCUMENT_EXPIRED' : 'DOCUMENT_EXPIRING';

    await this.notifications.createMany(
      recipients.map((row) => ({
        userId: row.user_id,
        type,
        documentId: row.document_id,
        ...this.describe(kind, row),
      })),
    );

    await this.sendDigests(kind, recipients);
    return claimedIds.length;
  }

  private describe(
    kind: ExpiryReminderKind,
    row: RecipientRow,
  ): { title: string; body: string } {
    const label = `${row.nama} (${row.nomor})`;

    if (kind === 'EXPIRED') {
      return {
        title: 'Dokumen telah berakhir',
        body: `${label} telah melewati expire date ${row.tanggal_berakhir} dan kini berstatus Berakhir.`,
      };
    }

    const when =
      Number(row.days_left) === 0
        ? 'hari ini'
        : `dalam ${Number(row.days_left)} hari`;
    return {
      title: 'Dokumen akan jatuh tempo',
      body: `${label} akan berakhir ${when} (${row.tanggal_berakhir}).`,
    };
  }

  /** One email per recipient listing every document in this run. */
  private async sendDigests(
    kind: ExpiryReminderKind,
    recipients: RecipientRow[],
  ): Promise<void> {
    if (!this.mail.enabled || recipients.length === 0) return;

    const byUser = new Map<
      string,
      { email: string; name: string; lines: DigestLine[] }
    >();
    for (const row of recipients) {
      const entry = byUser.get(row.user_id) ?? {
        email: row.email,
        name: row.display_name,
        lines: [],
      };
      entry.lines.push({
        nama: row.nama,
        nomor: row.nomor,
        tanggalBerakhir: row.tanggal_berakhir,
        daysLeft: Number(row.days_left),
      });
      byUser.set(row.user_id, entry);
    }

    for (const { email, name, lines } of byUser.values()) {
      const subject =
        kind === 'EXPIRED'
          ? `[DMS] ${lines.length} dokumen telah berakhir`
          : `[DMS] ${lines.length} dokumen akan jatuh tempo dalam ${EXPIRY_WINDOW_DAYS} hari`;

      const intro =
        kind === 'EXPIRED'
          ? 'Dokumen berikut telah melewati expire date dan kini berstatus Berakhir:'
          : `Dokumen berikut akan berakhir dalam ${EXPIRY_WINDOW_DAYS} hari ke depan:`;

      const body = [
        `Yth. ${name},`,
        '',
        intro,
        '',
        ...lines
          .sort((a, b) => a.daysLeft - b.daysLeft)
          .map((line) =>
            kind === 'EXPIRED'
              ? `- ${line.nama} (${line.nomor}), expire date ${line.tanggalBerakhir}`
              : `- ${line.nama} (${line.nomor}), expire date ${line.tanggalBerakhir}, sisa ${line.daysLeft} hari`,
          ),
        '',
        'Silakan tinjau dokumen tersebut di Document Management System.',
        '',
        'Email ini dikirim otomatis, mohon tidak membalas.',
      ].join('\n');

      const outcome = await this.mailer.send({
        to: [email],
        replyTo: this.mail.from,
        subject,
        text: body,
        attachments: [],
      });

      if (outcome.kind !== 'SENT') {
        this.logger.warn(
          `Expiry ${kind} email to ${email} not sent: ${outcome.reason}`,
        );
      }
    }
  }
}
