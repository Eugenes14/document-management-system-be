import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export const NOTIFICATION_TYPES = [
  'DOCUMENT_EXPIRING',
  'DOCUMENT_EXPIRED',
  /** A department-head approval step is waiting on this user. */
  'USER_APPROVAL_REQUEST',
  /** An approval request finished (approved or rejected); sent to super admins. */
  'USER_APPROVAL_OUTCOME',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/**
 * One in-app notification for one user (the bell in the header). Rows are
 * written by `DocumentLifecycleWorker` (document expiry) and
 * `UserApprovalMailer` (approval requests and outcomes); a user only ever
 * reads and marks their own.
 */
@Entity('notifications')
@Index('IDX_notifications_user_read', ['userId', 'readAt'])
export class Notification {
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 40 })
  type: NotificationType;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  /** The document the notification is about; kept as a plain id, no FK. */
  @Column({ type: 'uuid', nullable: true })
  documentId?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  readAt?: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;
}
