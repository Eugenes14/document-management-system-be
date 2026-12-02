import { Column, DeleteDateColumn, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

/**
 * The other party a document is issued by or signed with (formerly the free
 * text `documents.penerbit`). Documents point at it by `counter_party_id`.
 */
@Entity('counter_parties')
// Trigram index for the document search on counter party name; created by
// migration because TypeORM cannot express the operator class.
@Index('IDX_counter_parties_name_trgm', { synchronize: false })
export class CounterParty extends BaseEntity {
  @Index('UQ_counter_parties_code_active', {
    unique: true,
    where: 'deleted_at IS NULL',
  })
  @Column()
  code: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  description?: string | null;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt?: Date;
}
