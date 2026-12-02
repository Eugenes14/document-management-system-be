import { Column, DeleteDateColumn, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

@Entity()
export class Directorate extends BaseEntity {
  @Index('UQ_directorates_code_active', {
    unique: true,
    where: 'deleted_at IS NULL',
  })
  @Column()
  code: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description?: string;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt?: Date;
}
