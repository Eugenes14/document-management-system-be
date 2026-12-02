import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

/** Tracks a stored file so it can be deleted/served without trusting client input. */
@Entity()
export class Upload extends BaseEntity {
  @Column()
  filename: string;

  @Column()
  originalName: string;

  @Column()
  mimeType: string;

  @Column({ type: 'bigint' })
  size: number;

  @Column()
  path: string;

  @Index()
  @Column({ nullable: true })
  ownerId?: string;
}
