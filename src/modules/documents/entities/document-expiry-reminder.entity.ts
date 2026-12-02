import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { Document } from './document.entity';

export type ExpiryReminderKind = 'REMINDER_30' | 'EXPIRED';

/**
 * Which expiry notifications have already gone out. The unique key includes
 * the expire date, so a reminder is sent once per date: extending a
 * document's expire date makes it eligible for a fresh reminder.
 *
 * The insert itself is the claim (`ON CONFLICT DO NOTHING RETURNING`), which
 * keeps two worker instances from notifying twice.
 */
@Entity('document_expiry_reminders')
@Index(
  'UQ_document_expiry_reminders_doc_date_kind',
  ['documentId', 'tanggalBerakhir', 'kind'],
  { unique: true },
)
export class DocumentExpiryReminder {
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string;

  @Column({ type: 'uuid' })
  documentId: string;

  @Column({ type: 'date' })
  tanggalBerakhir: string;

  @Column({ type: 'varchar', length: 20 })
  kind: ExpiryReminderKind;

  @CreateDateColumn({ type: 'timestamptz' })
  sentAt: Date;

  @ManyToOne(() => Document, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document?: Document;
}
