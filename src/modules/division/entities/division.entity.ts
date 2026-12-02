import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { Directorate } from '../../directorate/entities/directorate.entity';

@Entity()
export class Division extends BaseEntity {
  @Index('UQ_divisions_code_active', {
    unique: true,
    where: 'deleted_at IS NULL',
  })
  @Column()
  code: string;

  @Column()
  name: string;

  @Column()
  directorate_id: string;

  @Column({ default: '' })
  description: string;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt?: Date;

  // RESTRICT, not SET NULL: `directorate_id` is NOT NULL, so SET NULL could
  // only ever fail with a not-null violation when a directorate is deleted.
  @ManyToOne(() => Directorate, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'directorate_id' })
  directorate: Directorate;
}
