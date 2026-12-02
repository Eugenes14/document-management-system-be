import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, IsNull, Repository } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import {
  DOCUMENT_CATEGORY,
  DOCUMENT_ERROR,
  EXTRACTION_STATUS,
  computeDocumentStatus,
  isPreviewableMime,
  type DocumentCategory,
} from '../../common/constants/document.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import type { DmsConfig } from '../../config/dms.config';
import { Branch } from '../branch/entities/branch.entity';
import { CounterParty } from '../counter-party/entities/counter-party.entity';
import { Directorate } from '../directorate/entities/directorate.entity';
import { Division } from '../division/entities/division.entity';
import {
  DocumentAccessService,
  type RequestContext,
} from './document-access.service';
import {
  DocumentAttachmentsService,
  type AcceptedAttachment,
} from './document-attachments.service';
import { DocumentFileService } from './document-file.service';
import { DocumentQueryService } from './document-query.service';
import { DocumentPolicy } from './document.policy';
import {
  toDocumentResponse,
  type DocumentResponse,
} from './document.serializer';
import type { CreateDocumentDto } from './dto/create-document.dto';
import type { ListDocumentsQueryDto } from './dto/list-documents-query.dto';
import type { UpdateDocumentDto } from './dto/update-document.dto';
import { Document } from './entities/document.entity';
import { DocumentVersion } from './entities/document-version.entity';
import type { UserContext } from './user-context';
import { DocumentTypeService } from '../document-types/document-types.service';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface DocumentListResult {
  data: DocumentResponse[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

interface OwnerUnit {
  directorateId: string | null;
  divisionId: string | null;
  branchId: string | null;
}

/** Metadata fields whose changes are worth recording in the audit diff. */
const AUDITED_FIELDS = [
  'category',
  'nama',
  'counterPartyId',
  'documentTypeId',
  'nomor',
  'deskripsi',
  'tanggalMulai',
  'tanggalBerakhir',
  'directorateId',
  'divisionId',
  'branchId',
  'statusMode',
  'statusManual',
] as const;

type AuditedField = (typeof AUDITED_FIELDS)[number];

@Injectable()
export class DocumentsService {
  private readonly dms: DmsConfig;

  constructor(
    @InjectRepository(Directorate)
    private readonly directorates: Repository<Directorate>,
    @InjectRepository(Division)
    private readonly divisions: Repository<Division>,
    @InjectRepository(Branch)
    private readonly branches: Repository<Branch>,
    @InjectRepository(CounterParty)
    private readonly counterParties: Repository<CounterParty>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly queryService: DocumentQueryService,
    private readonly access: DocumentAccessService,
    private readonly policy: DocumentPolicy,
    private readonly files: DocumentFileService,
    private readonly attachments: DocumentAttachmentsService,
    private readonly documentTypes: DocumentTypeService,
    private readonly activityLog: ActivityLogService,
    configService: ConfigService,
  ) {
    this.dms = configService.getOrThrow<DmsConfig>('dms');
  }

  async list(
    query: ListDocumentsQueryDto,
    ctx: UserContext,
  ): Promise<DocumentListResult> {
    this.policy.assertCanViewReport(ctx, query.expiringWithinDays);

    const { rows, total, snippets } = await this.queryService.list(query, ctx);
    const withSnippets = Boolean(query.q) && query.searchIn !== 'metadata';
    // One query for the whole page, so the list can show each row's other
    // documents without a request per row.
    const attachments = await this.attachments.listByVersion(
      rows.map((row) => row.version_id),
    );

    return {
      data: rows.map((row, index) =>
        toDocumentResponse(row, {
          no: (query.page - 1) * query.limit + index + 1,
          actions: this.policy.buildActions(
            ctx,
            isPreviewableMime(row.mime_type),
          ),
          ...(withSnippets
            ? { snippet: snippets.get(row.version_id) ?? null }
            : {}),
          attachments: attachments.get(row.version_id) ?? [],
        }),
      ),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async findOne(
    id: string,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<DocumentResponse> {
    const row = await this.access.requireRow(
      id,
      ctx,
      request,
      'GET /documents/:id',
    );

    await this.activityLog.logSafely({
      actor: ctx.username,
      actorId: ctx.id,
      type: 'view',
      action: ACTIVITY_ACTION.documentDetailViewed,
      target: `: ${row.nama} (${row.nomor})`,
      targetId: row.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { documentId: row.id },
    });

    return toDocumentResponse(row, {
      actions: this.policy.buildActions(ctx, isPreviewableMime(row.mime_type)),
      includeAuthors: true,
    });
  }

  /**
   * Upload is the one door into the system (R-11): the Secretary files every
   * document, whoever it belongs to, and picks its category and owning unit.
   *
   * The bytes are moved into storage *before* the transaction so a large file
   * is not copied while holding a database transaction open; if the
   * transaction then fails, the file is removed again so nothing is orphaned.
   */
  async create(
    dto: CreateDocumentDto,
    file: Express.Multer.File | undefined,
    attachmentFiles: Express.Multer.File[],
    ctx: UserContext,
    request: RequestContext,
  ): Promise<DocumentResponse> {
    if (!this.policy.canCreate(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        'POST /documents',
        null,
        'documents may only be uploaded by the secretary',
      );
    }

    const upload = this.files.requireFile(file);

    try {
      const unit = await this.resolveOwnerUnit(
        dto.category,
        dto.directorateId ?? null,
        dto.divisionId ?? null,
        dto.branchId ?? null,
      );
      await this.documentTypes.findByIdOrThrow(dto.documentTypeId);
      await this.assertCounterPartyExists(dto.counterPartyId);

      const tanggalMulai = dto.tanggalMulai ?? this.today();
      const tanggalBerakhir = dto.tanggalBerakhir ?? null;
      this.assertDateRange(tanggalMulai, tanggalBerakhir);

      const documentId = randomUUID();
      const versionId = randomUUID();
      const accepted = await this.files.accept(upload, versionId);
      let acceptedAttachments: AcceptedAttachment[] = [];

      try {
        acceptedAttachments = await this.attachments.accept(attachmentFiles);

        await this.dataSource.transaction(async (manager) => {
          await manager.insert(Document, {
            id: documentId,
            category: dto.category,
            nama: dto.nama,
            counterPartyId: dto.counterPartyId,
            documentTypeId: dto.documentTypeId,
            nomor: dto.nomor,
            deskripsi: dto.deskripsi ?? null,
            tanggalMulai,
            tanggalBerakhir,
            directorateId: unit.directorateId,
            divisionId: unit.divisionId,
            branchId: unit.branchId,
            statusMode: dto.status ? 'manual' : 'auto',
            statusManual: dto.status ?? null,
            status: computeDocumentStatus(
              dto.status ? 'manual' : 'auto',
              dto.status ?? null,
              tanggalBerakhir,
              this.today(),
            ),
            currentVersionId: null,
            createdBy: ctx.id,
          });

          await manager.insert(DocumentVersion, {
            id: versionId,
            documentId,
            versionNo: 1,
            storageKey: accepted.storageKey,
            originalName: accepted.originalName,
            extension: accepted.extension,
            mimeType: accepted.mimeType,
            size: String(accepted.size),
            checksumSha256: accepted.checksumSha256,
            uploadedBy: ctx.id,
            extractionStatus: EXTRACTION_STATUS.PENDING,
          });

          await manager.update(Document, documentId, {
            currentVersionId: versionId,
          });

          await this.attachments.insertRows(
            manager,
            documentId,
            versionId,
            acceptedAttachments,
            ctx,
          );

          await this.activityLog.log(
            {
              actor: ctx.username,
              actorId: ctx.id,
              type: 'create',
              action: ACTIVITY_ACTION.documentCreated,
              target: `: ${dto.nama} (${dto.nomor})`,
              targetId: documentId,
              ipAddress: request.ip,
              userAgent: request.userAgent,
              metadata: {
                versionId,
                versionNo: 1,
                originalName: accepted.originalName,
                size: accepted.size,
                mimeType: accepted.mimeType,
                checksum: accepted.checksumSha256,
                attachments: acceptedAttachments.map((item) => ({
                  id: item.id,
                  originalName: item.originalName,
                  size: item.size,
                })),
              },
            },
            manager,
          );
        });
      } catch (error) {
        await this.files.discard(accepted.storageKey);
        await this.attachments.discard(acceptedAttachments);
        throw error;
      }

      const row = await this.queryService.findOne(documentId, ctx);
      if (!row) throw this.access.notFound();

      return toDocumentResponse(row, {
        actions: this.policy.buildActions(
          ctx,
          isPreviewableMime(row.mime_type),
        ),
        includeAuthors: true,
      });
    } finally {
      await this.files.removeTemp(upload);
      await this.files.removeTemps(attachmentFiles);
    }
  }

  async update(
    id: string,
    dto: UpdateDocumentDto,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<DocumentResponse> {
    const document = await this.access.requireEntity(
      id,
      ctx,
      request,
      'PATCH /documents/:id',
    );

    if (!this.policy.canUpdate(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        'PATCH /documents/:id',
        id,
        'metadata may only be edited by the secretary',
      );
    }

    const before = this.snapshot(document);
    await this.applyPatch(document, dto);
    const after = this.snapshot(document);

    const changed = AUDITED_FIELDS.filter(
      (field) => before[field] !== after[field],
    );

    if (changed.length === 0) {
      const unchanged = await this.queryService.findOne(id, ctx);
      if (!unchanged) throw this.access.notFound();

      return toDocumentResponse(unchanged, {
        actions: this.policy.buildActions(
          ctx,
          isPreviewableMime(unchanged.mime_type),
        ),
        includeAuthors: true,
      });
    }

    document.updatedBy = ctx.id;

    // Moving a document between units changes who can see it, so it is
    // recorded under its own action rather than buried in a metadata diff.
    const moved =
      changed.includes('category') ||
      changed.includes('directorateId') ||
      changed.includes('divisionId') ||
      changed.includes('branchId');

    await this.dataSource.transaction(async (manager) => {
      await manager.save(Document, document);

      await this.activityLog.log(
        {
          actor: ctx.username,
          actorId: ctx.id,
          type: 'update',
          action: moved
            ? ACTIVITY_ACTION.documentMoved
            : ACTIVITY_ACTION.documentUpdated,
          target: `: ${document.nama} (${document.nomor})`,
          targetId: document.id,
          ipAddress: request.ip,
          userAgent: request.userAgent,
          metadata: {
            before: Object.fromEntries(
              changed.map((field) => [field, before[field]]),
            ),
            after: Object.fromEntries(
              changed.map((field) => [field, after[field]]),
            ),
          },
        },
        manager,
      );
    });

    const row = await this.queryService.findOne(id, ctx);
    if (!row) throw this.access.notFound();

    return toDocumentResponse(row, {
      actions: this.policy.buildActions(ctx, isPreviewableMime(row.mime_type)),
      includeAuthors: true,
    });
  }

  async remove(
    id: string,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const document = await this.access.requireEntity(
      id,
      ctx,
      request,
      'DELETE /documents/:id',
    );

    if (!this.policy.canDelete(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        'DELETE /documents/:id',
        id,
        'documents may only be deleted by the secretary',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      // Soft delete by hand rather than `softRemove`, which has no way to
      // record who did it. Versions and their files stay put: the row is
      // hidden, not destroyed (R-23).
      await manager.update(Document, id, {
        deletedAt: new Date(),
        deletedBy: ctx.id,
      });

      await this.activityLog.log(
        {
          actor: ctx.username,
          actorId: ctx.id,
          type: 'delete',
          action: ACTIVITY_ACTION.documentDeleted,
          target: `: ${document.nama} (${document.nomor})`,
          targetId: document.id,
          ipAddress: request.ip,
          userAgent: request.userAgent,
          metadata: { nama: document.nama, nomor: document.nomor },
        },
        manager,
      );
    });
  }

  private async applyPatch(
    document: Document,
    dto: UpdateDocumentDto,
  ): Promise<void> {
    const category: DocumentCategory = dto.category ?? document.category;
    const categoryChanged =
      dto.category !== undefined && dto.category !== document.category;

    // Once the category changes, a unit the caller did not re-state belongs to
    // the old shape and is dropped rather than carried into a combination the
    // CHECK constraint would reject anyway.
    const directorateId =
      dto.directorateId !== undefined
        ? dto.directorateId
        : categoryChanged
          ? null
          : (document.directorateId ?? null);
    const divisionId =
      dto.divisionId !== undefined
        ? dto.divisionId
        : categoryChanged
          ? null
          : (document.divisionId ?? null);
    const branchId =
      dto.branchId !== undefined
        ? dto.branchId
        : categoryChanged
          ? null
          : (document.branchId ?? null);

    const unit = await this.resolveOwnerUnit(
      category,
      directorateId,
      divisionId,
      branchId,
    );

    if (
      dto.counterPartyId !== undefined &&
      dto.counterPartyId !== document.counterPartyId
    ) {
      await this.assertCounterPartyExists(dto.counterPartyId);
      document.counterPartyId = dto.counterPartyId;
    }

    if (dto.documentTypeId !== undefined) {
      await this.documentTypes.findByIdOrThrow(dto.documentTypeId);
      document.documentTypeId = dto.documentTypeId;
    }

    const tanggalMulai = dto.tanggalMulai ?? document.tanggalMulai;
    const tanggalBerakhir =
      dto.tanggalBerakhir !== undefined
        ? dto.tanggalBerakhir
        : (document.tanggalBerakhir ?? null);

    this.assertDateRange(tanggalMulai, tanggalBerakhir);

    document.category = category;
    document.directorateId = unit.directorateId;
    document.divisionId = unit.divisionId;
    document.branchId = unit.branchId;
    document.tanggalMulai = tanggalMulai;
    document.tanggalBerakhir = tanggalBerakhir;

    if (dto.nama !== undefined) document.nama = dto.nama;
    if (dto.nomor !== undefined) document.nomor = dto.nomor;
    if (dto.deskripsi !== undefined) document.deskripsi = dto.deskripsi;

    // `status: null` is an instruction, not an omission: it hands the status
    // back to the automatic rule (R-51).
    if (dto.status !== undefined) {
      document.statusMode = dto.status ? 'manual' : 'auto';
      document.statusManual = dto.status ?? null;
    }

    // Re-derived on every edit so a new expire date or mode applies at once,
    // without waiting for the lifecycle worker.
    document.status = computeDocumentStatus(
      document.statusMode,
      document.statusManual ?? null,
      document.tanggalBerakhir ?? null,
      this.today(),
    );
  }

  private snapshot(document: Document): Record<AuditedField, unknown> {
    return {
      category: document.category,
      nama: document.nama,
      counterPartyId: document.counterPartyId,
      documentTypeId: document.documentTypeId,
      nomor: document.nomor,
      deskripsi: document.deskripsi ?? null,
      tanggalMulai: document.tanggalMulai,
      tanggalBerakhir: document.tanggalBerakhir ?? null,
      directorateId: document.directorateId ?? null,
      divisionId: document.divisionId ?? null,
      branchId: document.branchId ?? null,
      statusMode: document.statusMode,
      statusManual: document.statusManual ?? null,
    };
  }

  /**
   * Enforces the category/unit combinations from spec section 5.1 and checks that the
   * unit actually exists. The database has the same rule as a CHECK constraint
   * (R-10) — this layer exists so the caller gets a field-level error instead
   * of a driver error.
   */
  private async resolveOwnerUnit(
    category: DocumentCategory,
    directorateId: string | null,
    divisionId: string | null,
    branchId: string | null,
  ): Promise<OwnerUnit> {
    if (category === DOCUMENT_CATEGORY.SHAREHOLDER) {
      if (branchId || directorateId || divisionId) {
        throw this.invalidOwnerUnit(
          'A SHAREHOLDER document has no directorate, division or branch.',
        );
      }

      return { directorateId: null, divisionId: null, branchId: null };
    }

    if (category === DOCUMENT_CATEGORY.BRANCH) {
      if (!branchId || directorateId || divisionId) {
        throw this.invalidOwnerUnit(
          'A BRANCH document needs a branch and no directorate or division.',
        );
      }

      await this.assertBranchExists(branchId);
      return { directorateId: null, divisionId: null, branchId };
    }

    // Only BRANCH documents carry a branch.
    if (branchId) {
      throw this.invalidOwnerUnit('Only a BRANCH document may name a branch.');
    }

    if (category === DOCUMENT_CATEGORY.DIREKTORAT) {
      if (!directorateId || divisionId) {
        throw this.invalidOwnerUnit(
          'A DIREKTORAT document needs a directorate and no division.',
        );
      }

      await this.assertDirectorateExists(directorateId);
      return { directorateId, divisionId: null, branchId: null };
    }

    if (category === DOCUMENT_CATEGORY.DIVISI) {
      if (!divisionId || directorateId) {
        throw this.invalidOwnerUnit(
          'A DIVISI document needs a division and no directorate.',
        );
      }

      await this.assertDivisionExists(divisionId);
      return { directorateId: null, divisionId, branchId: null };
    }

    // BIS: either unit may be named as the PIC shown in the list, but not
    // both. The PIC grants nobody access: BIS documents are visible to the
    // secretary, super_user and every director regardless (spec section 5.1).
    if (directorateId && divisionId) {
      throw this.invalidOwnerUnit(
        'A BIS document may name a directorate or a division, not both.',
      );
    }

    if (directorateId) await this.assertDirectorateExists(directorateId);
    if (divisionId) await this.assertDivisionExists(divisionId);

    return { directorateId, divisionId, branchId: null };
  }

  private async assertBranchExists(id: string): Promise<void> {
    const exists = await this.branches.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!exists) {
      throw new AppException(
        'That branch does not exist.',
        HttpStatus.BAD_REQUEST,
        DOCUMENT_ERROR.UNIT_NOT_FOUND,
      );
    }
  }

  private async assertCounterPartyExists(id: string): Promise<void> {
    const exists = await this.counterParties.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!exists) {
      throw new AppException(
        'That counter party does not exist.',
        HttpStatus.BAD_REQUEST,
        DOCUMENT_ERROR.COUNTER_PARTY_NOT_FOUND,
      );
    }
  }

  private async assertDirectorateExists(id: string): Promise<void> {
    const exists = await this.directorates.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!exists) {
      throw new AppException(
        'That directorate does not exist.',
        HttpStatus.BAD_REQUEST,
        DOCUMENT_ERROR.UNIT_NOT_FOUND,
      );
    }
  }

  private async assertDivisionExists(id: string): Promise<void> {
    const exists = await this.divisions.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!exists) {
      throw new AppException(
        'That division does not exist.',
        HttpStatus.BAD_REQUEST,
        DOCUMENT_ERROR.UNIT_NOT_FOUND,
      );
    }
  }

  private assertDateRange(start: string, end: string | null): void {
    if (end && end < start) {
      throw new AppException(
        'The end date cannot be earlier than the start date.',
        HttpStatus.BAD_REQUEST,
        DOCUMENT_ERROR.INVALID_DATE_RANGE,
      );
    }
  }

  private invalidOwnerUnit(message: string): AppException {
    return new AppException(
      message,
      HttpStatus.BAD_REQUEST,
      DOCUMENT_ERROR.INVALID_OWNER_UNIT,
    );
  }

  /**
   * "Today" always means today in Jakarta, never the server's idea of it
   * (spec section 3). `en-CA` is the locale whose short date format is already
   * `YYYY-MM-DD`.
   */
  private today(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: this.dms.timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
}
