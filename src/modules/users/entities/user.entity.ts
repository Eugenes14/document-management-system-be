import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { Directorate } from '../../directorate/entities/directorate.entity';
import { Division } from '../../division/entities/division.entity';
import { Role } from '../../roles/entities/role.entity';

/**
 * `pending_approval` and `rejected` belong to the department-head approval
 * flow (`UserApprovalsService`): neither can log in, and only that flow moves
 * an account out of them — the plain status endpoint refuses to.
 */
export const USER_STATUSES = [
  'active',
  'inactive',
  'pending_approval',
  'rejected',
] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

/**
 * Uniqueness of `username` and `email` is scoped to rows that are not soft
 * deleted (`WHERE deleted_at IS NULL`). A plain unique index would keep a
 * deleted account's identifiers reserved forever, so re-creating someone with
 * the same email would fail on a constraint the API cannot even see —
 * `findOne` hides soft-deleted rows, so the service check passes and the
 * INSERT then blows up.
 *
 * Partial indexes are supported by PostgreSQL (the default), SQLite and SQL
 * Server. MySQL/MariaDB have no such feature and will silently index every
 * row, which brings the original problem back — see the README for the
 * fallback to use there.
 */
@Entity()
export class User extends BaseEntity {
  @Index('UQ_users_username_active', {
    unique: true,
    where: 'deleted_at IS NULL',
  })
  @Column()
  username: string;

  @Column()
  displayName: string;

  @Index('UQ_users_email_active', { unique: true, where: 'deleted_at IS NULL' })
  @Column()
  email: string;

  /** Never selected by default (§10.1) — fetch explicitly with `.addSelect('user.passwordHash')` only where a hash comparison is needed. */
  @Column({ select: false })
  passwordHash: string;

  @Column({ nullable: true })
  avatarUrl?: string;

  @Column({ nullable: true })
  phone?: string;

  @Column({ nullable: true })
  jobTitle?: string;

  @Index()
  @Column({ type: 'varchar', default: 'active' })
  status: UserStatus;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt?: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt?: Date;

  /**
   * Which unit this account belongs to — the whole of the document
   * visibility rule (DMS section 5.3) hangs off these two columns. A `directore`
   * without `directorateId`, or a `division_head`/`department_head` without
   * `divisionId`, sees zero documents rather than falling back to unfiltered
   * access (R-20), so `UsersService` refuses to save that combination.
   *
   * `divisionId` implies `directorateId`: it is derived server-side from
   * `divisions.directorate_id` and never taken from the request (R-32).
   */
  @Index('IDX_users_directorate_id')
  @Column({ type: 'uuid', nullable: true })
  directorateId?: string | null;

  @Index('IDX_users_division_id')
  @Column({ type: 'uuid', nullable: true })
  divisionId?: string | null;

  /**
   * Access to the restricted document categories, granted per account and
   * independent of role: BRANCH and SHAREHOLDER documents are visible only to
   * the secretary and to accounts with the matching flag.
   */
  @Column({ type: 'boolean', default: false })
  canViewBranchDocuments: boolean;

  @Column({ type: 'boolean', default: false })
  canViewShareholderDocuments: boolean;

  @ManyToOne(() => Directorate, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'directorate_id' })
  directorate?: Directorate | null;

  @ManyToOne(() => Division, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'division_id' })
  division?: Division | null;

  /**
   * Always many-to-many at the schema level (§10.3) — `AUTH_MULTI_ROLE`
   * only changes how many rows `UsersService` allows and how the auth
   * envelope serializes this array, never the join table shape.
   */
  @ManyToMany(() => Role, (role) => role.users, { eager: true })
  @JoinTable({ name: 'user_roles' })
  roles: Role[];
}
