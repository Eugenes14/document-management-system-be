import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { DOCUMENT_ERROR } from '../../common/constants/document.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import type { MailConfig } from '../../config/mail.config';
import { DocumentStorageService } from '../storage/document-storage.service';
import {
  DocumentAccessService,
  type RequestContext,
} from './document-access.service';
import { DocumentVersionsService } from './document-versions.service';
import { DocumentPolicy } from './document.policy';
import type { SendDocumentEmailDto } from './dto/send-email.dto';
import {
  DocumentEmailDelivery,
  type EmailDeliveryStatus,
} from './entities/document-email-delivery.entity';
import type { UserContext } from './user-context';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

/** Lowercased and de-duplicated, preserving the order the user typed. */
function normalizeAddresses(addresses: string[]): string[] {
  return [...new Set(addresses.map((address) => address.trim().toLowerCase()))];
}

export interface EmailDeliveryResponse {
  id: string;
  documentId: string;
  versionId: string;
  to: string[];
  cc: string[];
  subject: string;
  status: EmailDeliveryStatus;
  attempts: number;
  sentAt: string | null;
  error: string | null;
  createdAt: string;
}

@Injectable()
export class DocumentEmailService {
  private readonly mail: MailConfig;

  constructor(
    @InjectRepository(DocumentEmailDelivery)
    private readonly deliveries: Repository<DocumentEmailDelivery>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: DocumentAccessService,
    private readonly policy: DocumentPolicy,
    private readonly versions: DocumentVersionsService,
    private readonly storage: DocumentStorageService,
    private readonly activityLog: ActivityLogService,
    configService: ConfigService,
  ) {
    this.mail = configService.getOrThrow<MailConfig>('mail');
  }

  async sendEmail(
    documentId: string,
    dto: SendDocumentEmailDto,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<EmailDeliveryResponse> {
    const endpoint = 'POST /documents/:id/send-email';

    if (!this.mail.enabled) {
      throw new AppException(
        'Sending documents by email is currently disabled.',
        HttpStatus.SERVICE_UNAVAILABLE,
        DOCUMENT_ERROR.EMAIL_DISABLED,
      );
    }

    const { version, document: label } = await this.versions.resolveVersion(
      documentId,
      dto.versionId,
      ctx,
      request,
      endpoint,
    );

    if (!this.policy.canSendEmail(ctx)) {
      await this.access.denyAction(
        ctx,
        request,
        endpoint,
        documentId,
        'sending a document by email requires document.send_email',
      );
    }

    const to = normalizeAddresses(dto.to);
    // Copying someone who is already a direct recipient sends them the same
    // mail twice and reads as a mistake in the header.
    const cc = normalizeAddresses(dto.cc ?? []).filter(
      (address) => !to.includes(address),
    );

    this.assertAttachmentSize(Number(version.size));

    if (!(await this.storage.exists(version.storageKey))) {
      throw new AppException(
        'The stored file could not be found.',
        HttpStatus.INTERNAL_SERVER_ERROR,
        DOCUMENT_ERROR.FILE_MISSING,
      );
    }

    const subject = dto.subject ?? label;

    const delivery = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(
        manager.create(DocumentEmailDelivery, {
          documentId,
          versionId: version.id,
          toEmails: to,
          ccEmails: cc,
          replyToEmail: ctx.email,
          subject,
          body: dto.message ?? null,
          status: 'PENDING',
          requestedBy: ctx.id,
          ipAddress: request.ip,
          userAgent: request.userAgent,
        }),
      );

      await this.activityLog.log(
        {
          actor: ctx.username,
          actorId: ctx.id,
          type: 'send',
          action: ACTIVITY_ACTION.documentEmailQueued,
          target: `: ${label}`,
          targetId: documentId,
          ipAddress: request.ip,
          userAgent: request.userAgent,
          metadata: { deliveryId: saved.id, versionId: version.id, to, cc },
        },
        manager,
      );

      return saved;
    });

    return this.toResponse(delivery);
  }

  async listDeliveries(
    documentId: string,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<EmailDeliveryResponse[]> {
    await this.access.requireRow(
      documentId,
      ctx,
      request,
      'GET /documents/:id/email-deliveries',
    );

    const rows = await this.deliveries.find({
      where: { documentId },
      order: { createdAt: 'DESC' },
    });

    return rows.map((row) => this.toResponse(row));
  }

  async findDelivery(
    documentId: string,
    deliveryId: string,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<EmailDeliveryResponse> {
    await this.access.requireRow(
      documentId,
      ctx,
      request,
      'GET /documents/:id/email-deliveries/:deliveryId',
    );

    const row = await this.deliveries.findOne({
      where: { id: deliveryId, documentId },
    });

    if (!row) {
      throw new AppException(
        'That email delivery does not belong to this document.',
        HttpStatus.NOT_FOUND,
        DOCUMENT_ERROR.EMAIL_DELIVERY_NOT_FOUND,
      );
    }

    return this.toResponse(row);
  }

  private assertAttachmentSize(sizeBytes: number): void {
    const maxBytes = this.mail.maxAttachmentMb * 1024 * 1024;

    if (sizeBytes > maxBytes) {
      throw new AppException(
        `This file is too large to email (limit ${this.mail.maxAttachmentMb} MB).`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        DOCUMENT_ERROR.EMAIL_ATTACHMENT_TOO_LARGE,
      );
    }
  }

  private toResponse(row: DocumentEmailDelivery): EmailDeliveryResponse {
    return {
      id: row.id,
      documentId: row.documentId,
      versionId: row.versionId,
      to: row.toEmails,
      cc: row.ccEmails,
      subject: row.subject,
      status: row.status,
      attempts: row.attempts,
      sentAt: row.sentAt ? row.sentAt.toISOString() : null,
      error: row.error ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
