import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { DocumentVersion } from './document-version.entity';
import { Document } from './document.entity';

/**
 * A supporting file (the "wording", related paperwork) attached to one
 * version of a document. Unlike the version file itself it is never
 * text-extracted and is hard-deleted together with its bytes.
 *
 * `documentId` is denormalised from the version so access checks can go
 * straight through the document scope without joining the version first.
 */
@Entity('document_version_attachments')
@Index('IDX_document_version_attachments_version_id', ['versionId'])
@Index('IDX_document_version_attachments_document_id', ['documentId'])
@Index('UQ_document_version_attachments_storage_key', ['storageKey'], {
  unique: true,
})
export class DocumentVersionAttachment {
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string;

  @Column({ type: 'uuid' })
  documentId: string;

  @Column({ type: 'uuid' })
  versionId: string;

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

  @Column({ type: 'uuid' })
  uploadedBy: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Document, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'document_id' })
  document?: Document;

  @ManyToOne(() => DocumentVersion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'version_id' })
  version?: DocumentVersion;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploaded_by' })
  uploadedByUser?: User;
}
