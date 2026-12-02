import { Column, DeleteDateColumn, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

/**
 * A branch office. Documents of category BRANCH belong to exactly one branch
 * (`documents.branch_id`); only the secretary and super_user can see them.
 */
@Entity('branches')
export class Branch extends BaseEntity {
  @Index('UQ_branches_code_active', {
    unique: true,
    where: 'deleted_at IS NULL',
  })
  @Column()
  code: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  address?: string | null;

  @Column({ type: 'varchar', nullable: true })
  description?: string | null;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt?: Date;
}
