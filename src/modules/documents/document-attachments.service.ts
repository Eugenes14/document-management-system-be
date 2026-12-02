import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import {
  DOCUMENT_ERROR,
  isPreviewableMime,
} from '../../common/constants/document.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import type { DmsConfig } from '../../config/dms.config';
import { buildAttachmentStorageKey } from '../storage/document-storage.service';
import {
  DocumentAccessService,
  type RequestContext,
} from './document-access.service';
import {
  DocumentFileService,
  type AcceptedFile,
  type StreamedFile,
} from './document-file.service';
import { DocumentPolicy } from './document.policy';
import { DocumentVersion } from './entities/document-version.entity';
import { DocumentVersionAttachment } from './entities/document-version-attachment.entity';
import type { UserContext } from './user-context';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export type AcceptedAttachment = AcceptedFile & { id: string };

export interface DocumentAttachmentResponse {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  previewable: boolean;
  uploadedBy: { id: string; displayName: string } | null;
  createdAt: string;
}

/**
 * Supporting files attached to a document version ("wording", related
 * paperwork). They ride along with an upload — first document or new
 * version — and can be added or removed later from the version table.
 *
 * Reads go through the same document scope as the version file itself;
 * writes are Secretary-only, like every other write in the module.
 */
@Injectable()
export class DocumentAttachmentsService {
  private readonly dms: DmsConfig;

  constructor(
    @InjectRepository(DocumentVersionAttachment)
    private readonly attachments: Repository<DocumentVersionAttachment>,
    @InjectRepository(DocumentVersion)
    private readonly versions: Repository<DocumentVersion>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: DocumentAccessService,
    private readonly policy: DocumentPolicy,
    private readonly files: DocumentFileService,
    private readonly activityLog: ActivityLogService,
    configService: ConfigService,
  ) {
    this.dms = configService.getOrThrow<DmsConfig>('dms');
  }

  /** Validates and stores the attachment temp files; all or nothing. */
  async accept(files: Express.Multer.File[]): Promise<AcceptedAttachment[]> {
    if (files.length === 0) return [];
    this.assertCount(files.length, 0);
    return this.files.acceptMany(files, buildAttachmentStorageKey);
  }

  /** Removes stored attachments when the transaction that owned them failed. */
  async discard(accepted: AcceptedAttachment[]): Promise<void> {
    await this.files.discardMany(accepted.map((item) => item.storageKey));
  }

  /** Writes the rows for already-accepted attachments inside the caller's transaction. */
  async insertRows(
    manager: EntityManager,
    documentId: string,
    versionId: string,
    accepted: AcceptedAttachment[],
    ctx: UserContext,
  ): Promise<void> {
    if (accepted.length === 0) return;

    await manager.insert(
      DocumentVersionAttachment,
      accepted.map((item) => ({
        id: item.id,
        documentId,
        versionId,
        storageKey: item.storageKey,
        originalName: item.originalName,
        extension: item.extension,
        mimeType: item.mimeType,
        size: String(item.size),
        checksumSha256: item.checksumSha256,
        uploadedBy: ctx.id,
      })),
    );
  }

  /** Attachments of several versions, one query, grouped by version id. */
  async listByVersion(
    versionIds: string[],
  ): Promise<Map<string, DocumentAttachmentResponse[]>> {
    const grouped = new Map<string, DocumentAttachmentResponse[]>();
    if (versionIds.length === 0) return grouped;

    const rows = await this.attachments.find({
      where: { versionId: In(versionIds) },
      relations: { uploadedByUser: true },
      order: { createdAt: 'ASC' },
    });

    for (const row of rows) {
      const list = grouped.get(row.versionId) ?? [];
      list.push(this.toResponse(row));
      grouped.set(row.versionId, list);
    }

    return grouped;
  }

  /** `POST /documents/:id/versions/:versionId/attachments` */
  async add(
    documentId: string,
    versionId: string,
    files: Express.Multer.File[],
    ctx: UserContext,
    request: RequestContext,
  ): Promise<DocumentAttachmentResponse[]> {
    const endpoint = 'POST /documents/:id/versions/:versionId/attachments';

    try {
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
          'attachments may only be managed by the secretary',
        );
      }

      await this.requireVersion(documentId, versionId);

      if (files.length === 0) {
        throw new AppException(
          'At least one attachment is required.',
          HttpStatus.BAD_REQUEST,
          DOCUMENT_ERROR.FILE_REQUIRED,
        );
      }

      const existing = await this.attachments.count({ where: { versionId } });
      this.assertCount(files.length, existing);

      const accepted = await this.files.acceptMany(
        files,
        buildAttachmentStorageKey,
      );

      try {
        await this.dataSource.transaction(async (manager) => {
          await this.insertRows(manager, documentId, versionId, accepted, ctx);

          await this.activityLog.log(
            {
              actor: ctx.username,
              actorId: ctx.id,
              type: 'upload',
              action: ACTIVITY_ACTION.documentAttachmentAdded,
              target: `: ${row.nama} (${row.nomor})`,
              targetId: documentId,
              ipAddress: request.ip,
              userAgent: request.userAgent,
              metadata: {
                versionId,
                attachments: accepted.map((item) => ({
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
        await this.discard(accepted);
        throw error;
      }

      const grouped = await this.listByVersion([versionId]);
      const addedIds = new Set(accepted.map((item) => item.id));

      return (grouped.get(versionId) ?? []).filter((item) =>
        addedIds.has(item.id),
      );
    } finally {
      await this.files.removeTemps(files);
    }
  }

  /** `DELETE /documents/:id/versions/:versionId/attachments/:attachmentId` */
  async remove(
    documentId: string,
    versionId: string,
    attachmentId: string,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const endpoint =
      'DELETE /documents/:id/versions/:versionId/attachments/:attachmentId';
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
        'attachments may only be managed by the secretary',
      );
    }

    const attachment = await this.requireAttachment(
      documentId,
      versionId,
      attachmentId,
    );

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(DocumentVersionAttachment, attachment.id);

      await this.activityLog.log(
        {
          actor: ctx.username,
          actorId: ctx.id,
          type: 'delete',
          action: ACTIVITY_ACTION.documentAttachmentDeleted,
          target: `: ${row.nama} (${row.nomor})`,
          targetId: documentId,
          ipAddress: request.ip,
          userAgent: request.userAgent,
          metadata: {
            versionId,
            attachmentId,
            originalName: attachment.originalName,
            checksum: attachment.checksumSha256,
          },
        },
        manager,
      );
    });

    // Only once the row is gone: a failed delete must not leave a row that
    // points at bytes that no longer exist.
    await this.files.discard(attachment.storageKey);
  }

  /** Preview (inline) or download (attachment) of one attachment. */
  async open(
    documentId: string,
    versionId: string,
    attachmentId: string,
    disposition: 'inline' | 'attachment',
    ctx: UserContext,
    request: RequestContext,
  ): Promise<StreamedFile> {
    const endpoint = `GET /documents/:id/versions/:versionId/attachments/:attachmentId/${
      disposition === 'inline' ? 'preview' : 'download'
    }`;
    const row = await this.access.requireRow(
      documentId,
      ctx,
      request,
      endpoint,
    );

    // Attachments of an older version are as much "an older version" as its
    // main file, so the same permission applies (R-75).
    if (versionId !== row.version_id && !this.policy.canReadVersions(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        endpoint,
        documentId,
        'reading an older version requires document_version.read',
      );
    }

    const attachment = await this.requireAttachment(
      documentId,
      versionId,
      attachmentId,
    );

    if (disposition === 'inline' && !isPreviewableMime(attachment.mimeType)) {
      throw new AppException(
        'This file type cannot be previewed in the browser.',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        DOCUMENT_ERROR.PREVIEW_NOT_SUPPORTED,
      );
    }

    const streamed = await this.files.stream(attachment, disposition);

    await this.activityLog.logSafely({
      actor: ctx.username,
      actorId: ctx.id,
      type: disposition === 'inline' ? 'view' : 'download',
      action:
        disposition === 'inline'
          ? ACTIVITY_ACTION.documentAttachmentViewed
          : ACTIVITY_ACTION.documentAttachmentDownloaded,
      target: `: ${row.nama} (${row.nomor})`,
      targetId: documentId,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: {
        versionId,
        attachmentId,
        originalName: attachment.originalName,
      },
    });

    return streamed;
  }

  private assertCount(adding: number, existing: number): void {
    if (adding + existing > this.dms.maxAttachments) {
      throw new AppException(
        `A version can hold at most ${this.dms.maxAttachments} attachments.`,
        HttpStatus.BAD_REQUEST,
        DOCUMENT_ERROR.TOO_MANY_ATTACHMENTS,
      );
    }
  }

  private async requireVersion(
    documentId: string,
    versionId: string,
  ): Promise<void> {
    const exists = await this.versions.exists({
      where: { id: versionId, documentId },
    });

    if (!exists) {
      throw new AppException(
        'That version does not belong to this document.',
        HttpStatus.NOT_FOUND,
        DOCUMENT_ERROR.VERSION_NOT_FOUND,
      );
    }
  }

  private async requireAttachment(
    documentId: string,
    versionId: string,
    attachmentId: string,
  ): Promise<DocumentVersionAttachment> {
    const attachment = await this.attachments.findOne({
      where: { id: attachmentId, versionId, documentId },
    });

    if (!attachment) {
      throw new AppException(
        'That attachment does not belong to this version.',
        HttpStatus.NOT_FOUND,
        DOCUMENT_ERROR.ATTACHMENT_NOT_FOUND,
      );
    }

    return attachment;
  }

  private toResponse(
    attachment: DocumentVersionAttachment,
  ): DocumentAttachmentResponse {
    return {
      id: attachment.id,
      originalName: attachment.originalName,
      mimeType: attachment.mimeType,
      size: Number(attachment.size),
      previewable: isPreviewableMime(attachment.mimeType),
      uploadedBy: attachment.uploadedByUser
        ? {
            id: attachment.uploadedByUser.id,
            displayName: attachment.uploadedByUser.displayName,
          }
        : null,
      createdAt: attachment.createdAt.toISOString(),
    };
  }
}
