import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import type { EntityStatus } from '../../permissions/entities/permission.entity';
import { User } from '../../users/entities/user.entity';

/**
 * The project owners who sign off on every new department head, after the
 * head of that head's division (see `UserApprovalsService`). Approval runs in
 * ascending `sequence`: seq 1 approves before seq 2.
 *
 * Both uniques are partial on `deleted_at IS NULL` so a removed approver
 * releases their slot and their sequence number for reuse.
 */
@Entity('priority_approvers')
export class PriorityApprover extends BaseEntity {
  @Index('UQ_priority_approvers_user_active', {
    unique: true,
    where: 'deleted_at IS NULL',
  })
  @Column({ type: 'uuid' })
  userId: string;

  @Index('UQ_priority_approvers_sequence_active', {
    unique: true,
    where: 'deleted_at IS NULL',
  })
  @Column({ type: 'int' })
  sequence: number;

  /** Free text shown next to the name, e.g. the approver's position. */
  @Column({ default: '' })
  description: string;

  @Column({ type: 'varchar', default: 'active' })
  status: EntityStatus;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt?: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
