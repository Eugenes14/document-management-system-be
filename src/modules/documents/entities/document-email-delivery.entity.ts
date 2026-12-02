import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { User } from '../../users/entities/user.entity';
import { Document } from './document.entity';
import { DocumentVersion } from './document-version.entity';

export const EMAIL_DELIVERY_STATUS = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  SENT: 'SENT',
  FAILED: 'FAILED',
} as const;

export type EmailDeliveryStatus =
  (typeof EMAIL_DELIVERY_STATUS)[keyof typeof EMAIL_DELIVERY_STATUS];

/**
 * One queued "send this document by email" request. Sending happens off the
 * request thread — `DocumentEmailWorker` claims `PENDING` rows the same way
 * `ExtractionWorker` claims extraction jobs — so a slow or unreachable SMTP
 * server never makes the API wait.
 *
 * `replyToEmail` and `requestedBy` are a snapshot of the caller at the moment
 * the email was queued, not a live join: if that user's email later changes,
 * this row must keep reflecting what was actually put in the message.
 */
// `SnakeNamingStrategy.tableName` naively appends "s", which would name this
// table "document_email_deliverys" — pinned explicitly to the correct plural.
@Entity('document_email_deliveries')
@Check(
  'CHK_document_email_deliveries_status',
  "status IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED')",
)
@Index('IDX_document_email_deliveries_document_id', ['documentId'])
@Index('IDX_document_email_deliveries_queue', ['status', 'createdAt'], {
  where: "status IN ('PENDING', 'PROCESSING')",
})
export class DocumentEmailDelivery extends BaseEntity {
  @Column({ type: 'uuid' })
  documentId: string;

  @Column({ type: 'uuid' })
  versionId: string;

  @Column({ type: 'jsonb' })
  toEmails: string[];

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  ccEmails: string[];

  /** Always a single address: the account that pressed the button. */
  @Column({ type: 'varchar', length: 320 })
  replyToEmail: string;

  @Column({ type: 'varchar', length: 500 })
  subject: string;

  @Column({ type: 'text', nullable: true })
  body?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'PENDING' })
  status: EmailDeliveryStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  sentAt?: Date | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  error?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  messageId?: string | null;

  @Column({ type: 'uuid' })
  requestedBy: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ipAddress?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  userAgent?: string | null;

  @ManyToOne(() => Document, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'document_id' })
  document?: Document;

  @ManyToOne(() => DocumentVersion, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'version_id' })
  version?: DocumentVersion;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requested_by' })
  requestedByUser?: User;
}
