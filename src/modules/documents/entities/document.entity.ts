import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import type {
  DocumentCategory,
  DocumentStatus,
  DocumentStatusMode,
} from '../../../common/constants/document.constants';
import { Branch } from '../../branch/entities/branch.entity';
import { CounterParty } from '../../counter-party/entities/counter-party.entity';
import { Directorate } from '../../directorate/entities/directorate.entity';
import { Division } from '../../division/entities/division.entity';
import { DocumentType } from '../../document-types/entities/document-type.entity';
import { User } from '../../users/entities/user.entity';
import { DocumentVersion } from './document-version.entity';

/**
 * A document is metadata plus a pointer to its current file version; the bytes
 * themselves live in `document_versions` (spec section 9).
 *
 * `category` and the two unit columns together decide who may see the row
 * (spec section 5). The combination is constrained in the database as well as the
 * DTO (R-10) — DIREKTORAT carries a directorate and no division, DIVISI the
 * reverse, BRANCH a branch and neither of the others, and BIS at most one of
 * directorate/division as a display-only PIC. Only BRANCH may carry a branch.
 *
 * The CHECK constraints and trigram indexes are declared here so that
 * `migration:generate` sees them as wanted instead of dropping them. TypeORM
 * compares checks by name only; the trigram indexes need an operator class it
 * cannot express, so they are `synchronize: false` and created by migration.
 */
@Entity()
@Check(
  'CHK_documents_category',
  "category IN ('BIS', 'DIREKTORAT', 'DIVISI', 'BRANCH', 'SHAREHOLDER')",
)
@Check(
  'CHK_documents_owner_unit',
  `(category = 'DIREKTORAT' AND directorate_id IS NOT NULL AND division_id IS NULL AND branch_id IS NULL)
   OR (category = 'DIVISI' AND division_id IS NOT NULL AND directorate_id IS NULL AND branch_id IS NULL)
   OR (category = 'BRANCH' AND branch_id IS NOT NULL AND directorate_id IS NULL AND division_id IS NULL)
   OR (category = 'SHAREHOLDER' AND branch_id IS NULL AND directorate_id IS NULL AND division_id IS NULL)
   OR (category = 'BIS' AND branch_id IS NULL AND NOT (directorate_id IS NOT NULL AND division_id IS NOT NULL))`,
)
@Check(
  'CHK_documents_date_range',
  'tanggal_berakhir IS NULL OR tanggal_berakhir >= tanggal_mulai',
)
@Check(
  'CHK_documents_status_mode',
  `(status_mode = 'auto' AND status_manual IS NULL)
   OR (status_mode = 'manual' AND status_manual IN ('AKTIF', 'BERAKHIR'))`,
)
@Index('IDX_documents_nama_trgm', { synchronize: false })
@Index('IDX_documents_nomor_trgm', { synchronize: false })
@Check('CHK_documents_status', "status IN ('AKTIF', 'BERAKHIR')")
@Index('IDX_documents_category', ['category'], { where: 'deleted_at IS NULL' })
@Index('IDX_documents_status', ['status'], { where: 'deleted_at IS NULL' })
@Index('IDX_documents_directorate_id', ['directorateId'], {
  where: 'deleted_at IS NULL',
})
@Index('IDX_documents_division_id', ['divisionId'], {
  where: 'deleted_at IS NULL',
})
@Index('IDX_documents_branch_id', ['branchId'], {
  where: 'deleted_at IS NULL',
})
@Index('IDX_documents_counter_party_id', ['counterPartyId'])
@Index('IDX_documents_document_type_id', ['documentTypeId'])
@Index('IDX_documents_tanggal_mulai', ['tanggalMulai'])
@Index('IDX_documents_tanggal_berakhir', ['tanggalBerakhir'])
@Index('IDX_documents_created_at', ['createdAt'])
export class Document extends BaseEntity {
  @Column({ type: 'varchar', length: 20 })
  category: DocumentCategory;

  @Column({ type: 'varchar', length: 255 })
  nama: string;

  /** Replaces the old free-text `penerbit` column. */
  @Column({ type: 'uuid' })
  counterPartyId: string;

  @Column({ type: 'text', nullable: true })
  deskripsi?: string | null;

  @Column({ type: 'uuid' })
  documentTypeId: string;

  @Column({ type: 'varchar', length: 255 })
  nomor: string;

  /**
   * Kept as a `YYYY-MM-DD` string end to end (spec section 3). Converting to a JS
   * `Date` would re-interpret a plain calendar date in the process timezone
   * and shift it by a day either side of midnight.
   */
  @Column({ type: 'date' })
  tanggalMulai: string;

  /** NULL means "no end date" — the document stays AKTIF indefinitely (R-43). */
  @Column({ type: 'date', nullable: true })
  tanggalBerakhir?: string | null;

  @Column({ type: 'uuid', nullable: true })
  directorateId?: string | null;

  @Column({ type: 'uuid', nullable: true })
  divisionId?: string | null;

  @Column({ type: 'uuid', nullable: true })
  branchId?: string | null;

  /**
   * `auto` derives the status from `tanggalBerakhir` at query time; `manual`
   * pins it to `statusManual` because the uploader said so (R-51). The
   * resulting `status` is stored below.
   */
  @Column({ type: 'varchar', length: 10, default: 'auto' })
  statusMode: DocumentStatusMode;

  @Column({ type: 'varchar', length: 10, nullable: true })
  statusManual?: DocumentStatus | null;

  /**
   * The effective status. Set on every write from `computeDocumentStatus`,
   * and flipped to BERAKHIR by `DocumentLifecycleWorker` once the expire date
   * passes for an `auto` document.
   */
  @Column({ type: 'varchar', length: 10, default: 'AKTIF' })
  status: DocumentStatus;

  @Column({ type: 'uuid', nullable: true })
  currentVersionId?: string | null;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy?: string | null;

  @Column({ type: 'uuid', nullable: true })
  deletedBy?: string | null;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt?: Date | null;

  @ManyToOne(() => DocumentType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'document_type_id' })
  documentType?: DocumentType;

  @ManyToOne(() => Directorate, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'directorate_id' })
  directorate?: Directorate | null;

  @ManyToOne(() => Division, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'division_id' })
  division?: Division | null;

  @ManyToOne(() => Branch, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'branch_id' })
  branch?: Branch | null;

  @ManyToOne(() => CounterParty, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'counter_party_id' })
  counterParty?: CounterParty;

  @ManyToOne(() => DocumentVersion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'current_version_id' })
  currentVersion?: DocumentVersion | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  createdByUser?: User;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updatedByUser?: User | null;

  /** Declared so `migration:generate` keeps the foreign key on `deleted_by`. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'deleted_by' })
  deletedByUser?: User | null;
}
