import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import type { ExtractionStatus } from '../../../common/constants/document.constants';
import { User } from '../../users/entities/user.entity';
import { Document } from './document.entity';

/**
 * Written exactly as PostgreSQL normalises it (quoted "left", explicit
 * casts): TypeORM compares this string with the stored `typeorm_metadata`
 * value, so any other spelling reads as a change on every generate.
 */
export const SEARCH_VECTOR_EXPRESSION = `to_tsvector('simple'::regconfig, "left"(COALESCE(extracted_text, ''::text), 500000))`;

/**
 * One file behind a document (R-70). Uploading a new version adds a row and
 * moves `documents.current_version_id`. The file of an existing version can be
 * swapped in place by the secretary (`replacedAt`/`replacedBy` record that);
 * the version number and note never change.
 *
 * The extracted text lives per version rather than on `documents` on purpose:
 * each version has different content, so storing it one level up would let a
 * new upload overwrite the text while search results still pointed at it.
 *
 * Every schema object `migration:generate` would otherwise drop is declared
 * here, even the ones TypeORM cannot create itself:
 *  - `searchVector` is a generated tsvector column. It must stay mapped: an
 *    unmapped column is treated as stray and dropped, which silently breaks
 *    content search. `asExpression` has to match the `typeorm_metadata` row
 *    byte for byte, or every generate will try to recreate the column.
 *  - The GIN index on it is `synchronize: false` because TypeORM cannot express
 *    an index method; it is created by migration only.
 *  - `extracted_text` and `search_vector` are `select: false`; both can run to
 *    megabytes per row and must never reach a list or detail response (R-99).
 */
@Entity()
@Check(
  'CHK_document_versions_extraction_status',
  "extraction_status IN ('PENDING', 'PROCESSING', 'DONE', 'FAILED', 'NOT_APPLICABLE')",
)
@Index('IDX_document_versions_search_vector', { synchronize: false })
@Index('UQ_document_versions_document_version', ['documentId', 'versionNo'], {
  unique: true,
})
@Index('UQ_document_versions_storage_key', ['storageKey'], { unique: true })
@Index('IDX_document_versions_checksum', ['checksumSha256'])
@Index(
  'IDX_document_versions_extraction_queue',
  ['extractionStatus', 'createdAt'],
  {
    where: "extraction_status IN ('PENDING', 'PROCESSING')",
  },
)
export class DocumentVersion extends BaseEntity {
  @Column({ type: 'uuid' })
  documentId: string;

  @Column({ type: 'int' })
  versionNo: number;

  @Column({ type: 'varchar', length: 500 })
  storageKey: string;

  @Column({ type: 'varchar', length: 500 })
  originalName: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  extension?: string | null;

  @Column({ type: 'varchar', length: 255 })
  mimeType: string;

  @Column({ type: 'bigint' })
  size: string;

  @Column({ type: 'char', length: 64 })
  checksumSha256: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note?: string | null;

  @Column({ type: 'uuid' })
  uploadedBy: string;

  /** Set when the file was swapped in place after the version was created. */
  @Column({ type: 'timestamptz', nullable: true })
  replacedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  replacedBy?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'PENDING' })
  extractionStatus: ExtractionStatus;

  @Column({ type: 'int', default: 0 })
  extractionAttempts: number;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  extractionError?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  extractionStartedAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  extractedAt?: Date | null;

  @Column({ type: 'text', nullable: true, select: false })
  extractedText?: string | null;

  /** Maintained by PostgreSQL; queried through raw SQL only. */
  @Column({
    type: 'tsvector',
    generatedType: 'STORED',
    asExpression: SEARCH_VECTOR_EXPRESSION,
    nullable: true,
    select: false,
    insert: false,
    update: false,
  })
  searchVector?: string | null;

  @ManyToOne(() => Document, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'document_id' })
  document?: Document;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploaded_by' })
  uploadedByUser?: User;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'replaced_by' })
  replacedByUser?: User | null;
}
