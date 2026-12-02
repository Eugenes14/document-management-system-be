import { Column, DeleteDateColumn, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';

/**
 * Master list of document kinds (Akta, PKS, MOU, …). Rows are never hard
 * deleted: a type still referenced by an old document must keep resolving, so
 * retirement means `status = 'inactive'`, which only hides it from the upload
 * dropdown (R-40). `documents.document_type_id` is ON DELETE RESTRICT to make
 * that non-negotiable at the schema level.
 */
@Entity()
export class DocumentType extends BaseEntity {
  @Index('UQ_document_types_code', { unique: true })
  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt?: Date;
}
