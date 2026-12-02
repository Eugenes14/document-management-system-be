import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  Unique,
} from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { Division } from '../../division/entities/division.entity';
import { User } from '../../users/entities/user.entity';
import { UserApprovalRequest } from './user-approval-request.entity';

export const APPROVAL_STEP_STATUS = {
  WAITING: 'waiting',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SKIPPED: 'skipped',
} as const;

export type ApprovalStepStatus =
  (typeof APPROVAL_STEP_STATUS)[keyof typeof APPROVAL_STEP_STATUS];

export const APPROVER_TYPE = {
  DIVISION_HEAD: 'division_head',
  PRIORITY_APPROVER: 'priority_approver',
} as const;

export type ApproverType = (typeof APPROVER_TYPE)[keyof typeof APPROVER_TYPE];

/**
 * One link of the chain. Exactly one step per request is `pending` at a time;
 * the ones after it are `waiting`.
 *
 * A `division_head` step names a division rather than a person, so whichever
 * active head of that division is around may decide it. A
 * `priority_approver` step names the person, snapshotted from
 * `priority_approvers` when the request opened.
 */
@Entity('user_approval_steps')
@Unique('UQ_user_approval_steps_request_order', ['requestId', 'stepOrder'])
@Check(
  'CHK_user_approval_steps_status',
  "status IN ('waiting', 'pending', 'approved', 'rejected', 'skipped')",
)
@Check(
  'CHK_user_approval_steps_approver_type',
  "approver_type IN ('division_head', 'priority_approver')",
)
@Index('IDX_user_approval_steps_status_approver', ['status', 'approverUserId'])
@Index('IDX_user_approval_steps_status_division', ['status', 'divisionId'])
@Index('IDX_user_approval_steps_acted_by', ['actedById'])
export class UserApprovalStep extends BaseEntity {
  @Column({ type: 'uuid' })
  requestId: string;

  @Column({ type: 'int' })
  stepOrder: number;

  @Column({ type: 'varchar', length: 30 })
  approverType: ApproverType;

  @Column({ type: 'uuid', nullable: true })
  divisionId: string | null;

  @Column({ type: 'uuid', nullable: true })
  approverUserId: string | null;

  @Column({ type: 'varchar', length: 20, default: 'waiting' })
  status: ApprovalStepStatus;

  @Column({ type: 'uuid', nullable: true })
  actedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  actedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @ManyToOne(() => UserApprovalRequest, (request) => request.steps, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'request_id' })
  request: UserApprovalRequest;

  @ManyToOne(() => Division, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'division_id' })
  division: Division | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approver_user_id' })
  approverUser: User | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'acted_by_id' })
  actedBy: User | null;
}
