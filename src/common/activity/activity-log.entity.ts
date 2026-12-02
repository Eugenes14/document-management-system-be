import { Check, Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../database/base.entity';

export type ActivityType =
  | 'create'
  | 'update'
  | 'delete'
  | 'login'
  | 'view'
  | 'upload'
  | 'download'
  | 'send';

export type ActivityResult = 'SUCCESS' | 'DENIED' | 'FAILED';

/**
 * Backs `GET /dashboard/summary`'s activity feed and, since the DMS module,
 * the document audit trail (spec section 13). Cross-cutting infrastructure
 * (every domain module writes to it) rather than a business module itself,
 * so it lives under `common/` alongside the other framework-level pieces.
 *
 * The original four columns stay as they were — `actor` is still the human
 * identifier and `target` the human-readable label. The DMS columns add what
 * an audit trail actually needs: who (`actorId`), on what (`targetId`),
 * with what outcome (`result`), from where (`ipAddress`/`userAgent`), and the
 * before/after diff (`metadata`). There is no update or delete path for this
 * table by design.
 */
@Entity()
@Check('CHK_activity_logs_result', "result IN ('SUCCESS', 'DENIED', 'FAILED')")
@Index('IDX_activity_logs_type_target_id', ['type', 'targetId'])
@Index('IDX_activity_logs_created_at', ['createdAt'])
export class ActivityLog extends BaseEntity {
  @Column()
  actor: string;

  @Index('IDX_activity_logs_actor_id')
  @Column({ type: 'uuid', nullable: true })
  actorId?: string | null;

  @Column({ type: 'varchar' })
  type: ActivityType;

  @Column()
  action: string;

  @Column()
  target: string;

  @Column({ type: 'varchar', nullable: true })
  targetId?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'SUCCESS' })
  result: ActivityResult;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ipAddress?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  userAgent?: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, unknown> | null;
}
