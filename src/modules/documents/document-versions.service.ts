import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import {
  DOCUMENT_ERROR,
  EXTRACTION_STATUS,
  isPreviewableMime,
} from '../../common/constants/document.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import {
  DocumentAccessService,
  type RequestContext,
} from './document-access.service';
import {
  DocumentAttachmentsService,
  type AcceptedAttachment,
  type DocumentAttachmentResponse,
} from './document-attachments.service';
import {
  DocumentFileService,
  type AcceptedFile,
  type StreamedFile,
} from './document-file.service';
import { DocumentPolicy } from './document.policy';
import type { UploadVersionDto } from './dto/version.dto';
import { Document } from './entities/document.entity';
import { DocumentVersion } from './entities/document-version.entity';
import type { UserContext } from './user-context';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface DocumentVersionResponse {
  id: string;
  versionNo: number;
  originalName: string;
  mimeType: string;
  size: number;
  checksumSha256: string;
  note: string | null;
  extractionStatus: string;
  extractionError: string | null;
  isCurrent: boolean;
  previewable: boolean;
  uploadedBy: { id: string; displayName: string } | null;
  /** When the file of this version was last swapped in place, if ever. */
  replacedAt: string | null;
  attachments: DocumentAttachmentResponse[];
  createdAt: string;
}

@Injectable()
export class DocumentVersionsService {
  private readonly logger = new Logger(DocumentVersionsService.name);

  constructor(
    @InjectRepository(DocumentVersion)
    private readonly versions: Repository<DocumentVersion>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: DocumentAccessService,
    private readonly policy: DocumentPolicy,
    private readonly files: DocumentFileService,
    private readonly attachments: DocumentAttachmentsService,
    private readonly activityLog: ActivityLogService,
  ) {}

  async list(
    documentId: string,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<DocumentVersionResponse[]> {
    const row = await this.access.requireRow(
      documentId,
      ctx,
      request,
      'GET /documents/:id/versions',
    );

    const versions = await this.versions.find({
      where: { documentId },
      relations: { uploadedByUser: true },
      order: { versionNo: 'DESC' },
    });

    const attachments = await this.attachments.listByVersion(
      versions.map((version) => version.id),
    );

    return versions.map((version) => ({
      id: version.id,
      versionNo: version.versionNo,
      originalName: version.originalName,
      mimeType: version.mimeType,
      size: Number(version.size),
      checksumSha256: version.checksumSha256,
      note: version.note ?? null,
      extractionStatus: version.extractionStatus,
      extractionError: version.extractionError ?? null,
      isCurrent: version.id === row.version_id,
      previewable: isPreviewableMime(version.mimeType),
      uploadedBy: version.uploadedByUser
        ? {
            id: version.uploadedByUser.id,
            displayName: version.uploadedByUser.displayName,
          }
        : null,
      replacedAt: version.replacedAt?.toISOString() ?? null,
      attachments: attachments.get(version.id) ?? [],
      createdAt: version.createdAt.toISOString(),
    }));
  }

  /**
   * Adds a version and points the document at it, with any attachments the
   * request carried. Replacing the file of an existing version is the other
   * way content changes — see `replaceFile`.
   */
  async upload(
    documentId: string,
    dto: UploadVersionDto,
    file: Express.Multer.File | undefined,
    attachmentFiles: Express.Multer.File[],
    ctx: UserContext,
    request: RequestContext,
  ): Promise<DocumentVersionResponse> {
    const endpoint = 'POST /documents/:id/versions';
    const row = await this.access.requireRow(
      documentId,
      ctx,
      request,
      endpoint,
    );

    if (!this.policy.canUploadVersion(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        endpoint,
        documentId,
        'new versions may only be uploaded by the secretary',
      );
    }

    const upload = this.files.requireFile(file);

    try {
      const versionId = randomUUID();
      const accepted = await this.files.accept(upload, versionId);
      let acceptedAttachments: AcceptedAttachment[] = [];

      try {
        acceptedAttachments = await this.attachments.accept(attachmentFiles);

        const versionNo = await this.dataSource.transaction(
          async (manager): Promise<number> => {
            // The row lock is what makes concurrent uploads safe: without it
            // two requests both read the same MAX(version_no), compute the
            // same next number and one dies on the unique index (R-72).
            await manager
              .createQueryBuilder(Document, 'd')
              .setLock('pessimistic_write')
              .where('d.id = :id AND d.deleted_at IS NULL', { id: documentId })
              .getOne();

            const highest = await manager
              .createQueryBuilder(DocumentVersion, 'v')
              .select('MAX(v.versionNo)', 'max')
              .where('v.documentId = :documentId', { documentId })
              .getRawOne<{ max: number | null }>();

            const nextVersionNo = Number(highest?.max ?? 0) + 1;

            await manager.insert(DocumentVersion, {
              id: versionId,
              documentId,
              versionNo: nextVersionNo,
              storageKey: accepted.storageKey,
              originalName: accepted.originalName,
              extension: accepted.extension,
              mimeType: accepted.mimeType,
              size: String(accepted.size),
              checksumSha256: accepted.checksumSha256,
              note: dto.note ?? null,
              uploadedBy: ctx.id,
              extractionStatus: EXTRACTION_STATUS.PENDING,
            });

            await manager.update(Document, documentId, {
              currentVersionId: versionId,
              updatedBy: ctx.id,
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
                type: 'upload',
                action: ACTIVITY_ACTION.documentVersionUploaded,
                target: `: ${row.nama} (${row.nomor})`,
                targetId: documentId,
                ipAddress: request.ip,
                userAgent: request.userAgent,
                metadata: {
                  versionId,
                  versionNo: nextVersionNo,
                  originalName: accepted.originalName,
                  size: accepted.size,
                  mimeType: accepted.mimeType,
                  checksum: accepted.checksumSha256,
                  note: dto.note ?? null,
                  attachments: acceptedAttachments.map((item) => ({
                    id: item.id,
                    originalName: item.originalName,
                    size: item.size,
                  })),
                },
              },
              manager,
            );

            return nextVersionNo;
          },
        );

        const attachments = await this.attachments.listByVersion([versionId]);

        return {
          id: versionId,
          versionNo,
          originalName: accepted.originalName,
          mimeType: accepted.mimeType,
          size: accepted.size,
          checksumSha256: accepted.checksumSha256,
          note: dto.note ?? null,
          extractionStatus: EXTRACTION_STATUS.PENDING,
          extractionError: null,
          isCurrent: true,
          previewable: isPreviewableMime(accepted.mimeType),
          uploadedBy: { id: ctx.id, displayName: ctx.displayName },
          replacedAt: null,
          attachments: attachments.get(versionId) ?? [],
          createdAt: new Date().toISOString(),
        };
      } catch (error) {
        await this.files.discard(accepted.storageKey);
        await this.attachments.discard(acceptedAttachments);
        throw error;
      }
    } finally {
      await this.files.removeTemp(upload);
      await this.files.removeTemps(attachmentFiles);
    }
  }

  /**
   * Swaps the file behind an existing version, keeping its number, note and
   * attachments. The new bytes get a fresh storage key (the old key is still
   * referenced until the transaction commits); the old file is removed only
   * after the commit, so a failure at any point leaves exactly one consistent
   * file behind the row. Extraction is reset so the worker re-reads the new
   * file.
   */
  async replaceFile(
    documentId: string,
    versionId: string,
    file: Express.Multer.File | undefined,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<DocumentVersionResponse> {
    const endpoint = 'PUT /documents/:id/versions/:versionId/file';
    const row = await this.access.requireRow(
      documentId,
      ctx,
      request,
      endpoint,
    );

    if (!this.policy.canReplaceVersion(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        endpoint,
        documentId,
        'version files may only be replaced by the secretary',
      );
    }

    const upload = this.files.requireFile(file);

    try {
      const exists = await this.versions.exists({
        where: { id: versionId, documentId },
      });
      if (!exists) throw this.versionNotFound();

      const accepted: AcceptedFile = await this.files.accept(
        upload,
        randomUUID(),
      );
      let oldStorageKey: string;

      try {
        oldStorageKey = await this.dataSource.transaction(
          async (manager): Promise<string> => {
            const previous = await manager
              .createQueryBuilder(DocumentVersion, 'v')
              .setLock('pessimistic_write')
              .where('v.id = :versionId AND v.documentId = :documentId', {
                versionId,
                documentId,
              })
              .getOne();

            if (!previous) throw this.versionNotFound();

            await manager.update(DocumentVersion, versionId, {
              storageKey: accepted.storageKey,
              originalName: accepted.originalName,
              extension: accepted.extension,
              mimeType: accepted.mimeType,
              size: String(accepted.size),
              checksumSha256: accepted.checksumSha256,
              replacedAt: new Date(),
              replacedBy: ctx.id,
              extractionStatus: EXTRACTION_STATUS.PENDING,
              extractionAttempts: 0,
              extractionError: null,
              extractionStartedAt: null,
              extractedAt: null,
              extractedText: null,
            });

            await manager.update(Document, documentId, {
              updatedBy: ctx.id,
            });

            await this.activityLog.log(
              {
                actor: ctx.username,
                actorId: ctx.id,
                type: 'upload',
                action: ACTIVITY_ACTION.documentVersionReplaced,
                target: `: ${row.nama} (${row.nomor})`,
                targetId: documentId,
                ipAddress: request.ip,
                userAgent: request.userAgent,
                metadata: {
                  versionId,
                  versionNo: previous.versionNo,
                  before: {
                    originalName: previous.originalName,
                    size: Number(previous.size),
                    mimeType: previous.mimeType,
                    checksum: previous.checksumSha256,
                  },
                  after: {
                    originalName: accepted.originalName,
                    size: accepted.size,
                    mimeType: accepted.mimeType,
                    checksum: accepted.checksumSha256,
                  },
                },
              },
              manager,
            );

            return previous.storageKey;
          },
        );
      } catch (error) {
        await this.files.discard(accepted.storageKey);
        throw error;
      }

      // Only after the commit: until then the row still pointed at it.
      await this.files.discard(oldStorageKey);

      const version = await this.versions.findOne({
        where: { id: versionId },
        relations: { uploadedByUser: true },
      });
      if (!version) throw this.versionNotFound();

      const attachments = await this.attachments.listByVersion([versionId]);

      return {
        id: version.id,
        versionNo: version.versionNo,
        originalName: version.originalName,
        mimeType: version.mimeType,
        size: Number(version.size),
        checksumSha256: version.checksumSha256,
        note: version.note ?? null,
        extractionStatus: version.extractionStatus,
        extractionError: version.extractionError ?? null,
        isCurrent: version.id === row.version_id,
        previewable: isPreviewableMime(version.mimeType),
        uploadedBy: version.uploadedByUser
          ? {
              id: version.uploadedByUser.id,
              displayName: version.uploadedByUser.displayName,
            }
          : null,
        replacedAt: version.replacedAt?.toISOString() ?? null,
        attachments: attachments.get(versionId) ?? [],
        createdAt: version.createdAt.toISOString(),
      };
    } finally {
      await this.files.removeTemp(upload);
    }
  }

  async preview(
    documentId: string,
    versionId: string | undefined,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<StreamedFile> {
    const endpoint = 'GET /documents/:id/preview';
    const { version, document } = await this.resolveVersion(
      documentId,
      versionId,
      ctx,
      request,
      endpoint,
    );

    if (!isPreviewableMime(version.mimeType)) {
      throw new AppException(
        'This file type cannot be previewed in the browser.',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        DOCUMENT_ERROR.PREVIEW_NOT_SUPPORTED,
      );
    }

    const streamed = await this.files.stream(version, 'inline');

    await this.activityLog.logSafely({
      actor: ctx.username,
      actorId: ctx.id,
      type: 'view',
      action: ACTIVITY_ACTION.documentViewed,
      target: `: ${document}`,
      targetId: documentId,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { versionId: version.id },
    });

    return streamed;
  }

  async download(
    documentId: string,
    versionId: string | undefined,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<StreamedFile> {
    const endpoint = 'GET /documents/:id/download';
    const { version, document } = await this.resolveVersion(
      documentId,
      versionId,
      ctx,
      request,
      endpoint,
    );

    const streamed = await this.files.stream(version, 'attachment');

    await this.activityLog.logSafely({
      actor: ctx.username,
      actorId: ctx.id,
      type: 'download',
      action: ACTIVITY_ACTION.documentDownloaded,
      target: `: ${document}`,
      targetId: documentId,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { versionId: version.id },
    });

    return streamed;
  }

  /**
   * Printing happens in the browser, from the preview the user already has
   * open — there is nothing for the server to render. This endpoint exists
   * purely so the act of printing leaves a trace (R-114).
   */
  async logPrint(
    documentId: string,
    versionId: string | undefined,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const { version, document } = await this.resolveVersion(
      documentId,
      versionId,
      ctx,
      request,
      'POST /documents/:id/print-log',
    );

    await this.activityLog.logSafely({
      actor: ctx.username,
      actorId: ctx.id,
      type: 'view',
      action: ACTIVITY_ACTION.documentPrinted,
      target: `: ${document}`,
      targetId: documentId,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { versionId: version.id },
    });
  }

  /**
   * Puts a version back in the queue after a permanent failure — typically
   * because Tika was misconfigured or a language pack was missing, not because
   * the file is bad. Anything still in flight is left alone (spec section 10.5).
   */
  async retryExtraction(
    documentId: string,
    versionId: string,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const endpoint = 'POST /documents/:id/versions/:versionId/extraction/retry';
    const row = await this.access.requireRow(
      documentId,
      ctx,
      request,
      endpoint,
    );

    if (!this.policy.canRetryExtraction(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        endpoint,
        documentId,
        'extraction may only be retried by the secretary',
      );
    }

    const version = await this.versions.findOne({
      where: { id: versionId, documentId },
    });

    if (!version) throw this.versionNotFound();

    if (
      version.extractionStatus !== EXTRACTION_STATUS.FAILED &&
      version.extractionStatus !== EXTRACTION_STATUS.NOT_APPLICABLE
    ) {
      throw new AppException(
        'Only a failed extraction can be retried.',
        HttpStatus.CONFLICT,
        DOCUMENT_ERROR.EXTRACTION_NOT_RETRYABLE,
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.update(DocumentVersion, versionId, {
        extractionStatus: EXTRACTION_STATUS.PENDING,
        extractionAttempts: 0,
        extractionError: null,
      });

      await this.activityLog.log(
        {
          actor: ctx.username,
          actorId: ctx.id,
          type: 'upload',
          action: ACTIVITY_ACTION.documentExtractionRetried,
          target: `: ${row.nama} (${row.nomor})`,
          targetId: documentId,
          ipAddress: request.ip,
          userAgent: request.userAgent,
          metadata: { versionId },
        },
        manager,
      );
    });
  }

  /**
   * Resolves which version a file request refers to, defaulting to the current
   * one. Reaching an older version is a separate permission, so a role can be
   * limited to the live document by revoking `document_version.read` alone,
   * without touching any code (R-75).
   */
  async resolveVersion(
    documentId: string,
    versionId: string | undefined,
    ctx: UserContext,
    request: RequestContext,
    endpoint: string,
  ): Promise<{ version: DocumentVersion; document: string }> {
    const row = await this.access.requireRow(
      documentId,
      ctx,
      request,
      endpoint,
    );
    const label = `${row.nama} (${row.nomor})`;

    if (!versionId || versionId === row.version_id) {
      const current = await this.versions.findOne({
        where: { id: row.version_id },
      });

      if (!current) throw this.versionNotFound();
      return { version: current, document: label };
    }

    if (!this.policy.canReadVersions(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        endpoint,
        documentId,
        'reading an older version requires document_version.read',
      );
    }

    const version = await this.versions.findOne({
      where: { id: versionId, documentId },
    });

    if (!version) throw this.versionNotFound();

    return { version, document: label };
  }

  private versionNotFound(): AppException {
    return new AppException(
      'That version does not belong to this document.',
      HttpStatus.NOT_FOUND,
      DOCUMENT_ERROR.VERSION_NOT_FOUND,
    );
  }
}
