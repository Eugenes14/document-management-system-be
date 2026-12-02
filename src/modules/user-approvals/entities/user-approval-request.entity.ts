import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { User } from '../../users/entities/user.entity';
import { UserApprovalStep } from './user-approval-step.entity';

export const APPROVAL_REQUEST_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
} as const;

export type ApprovalRequestStatus =
  (typeof APPROVAL_REQUEST_STATUS)[keyof typeof APPROVAL_REQUEST_STATUS];

/**
 * One run of the department-head approval chain for one account.
 *
 * A user can collect several over time (an edit that re-triggers approval
 * cancels the running one and opens a new one), so "the" request for a user
 * is always the most recent row.
 */
@Entity('user_approval_requests')
@Check(
  'CHK_user_approval_requests_status',
  "status IN ('pending', 'approved', 'rejected', 'cancelled')",
)
@Index('IDX_user_approval_requests_user_status', ['userId', 'status'])
export class UserApprovalRequest extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: ApprovalRequestStatus;

  /** `step_order` of the step waiting for a decision; meaningless once finished. */
  @Column({ type: 'int', default: 1 })
  currentStep: number;

  @Column({ type: 'int' })
  totalSteps: number;

  @Column({ type: 'uuid', nullable: true })
  requestedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'requested_by_id' })
  requestedBy: User | null;

  @OneToMany(() => UserApprovalStep, (step) => step.request)
  steps: UserApprovalStep[];
}
