import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { DOCUMENT_ERROR } from '../../common/constants/document.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import { DocumentQueryService } from './document-query.service';
import type { DocumentRow } from './document.serializer';
import { Document } from './entities/document.entity';
import type { UserContext } from './user-context';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

/** Request-scoped facts the audit trail needs but the domain does not. */
export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
}

/**
 * The single gate between a document id in a URL and the row behind it.
 *
 * Nothing outside this class turns an id into a document, which is what makes
 * the scope rule enforceable in one place (R-21) instead of being re-derived —
 * and eventually got wrong — per endpoint.
 */
@Injectable()
export class DocumentAccessService {
  constructor(
    @InjectRepository(Document)
    private readonly repository: Repository<Document>,
    private readonly queryService: DocumentQueryService,
    private readonly activityLog: ActivityLogService,
  ) {}

  /**
   * A document the caller may not see is reported as missing, not forbidden
   * (R-22). A 403 would confirm that a document with that id exists, which is
   * exactly what the scope rule is there to hide — so the refusal is recorded
   * in the audit trail rather than in the response.
   */
  async requireRow(
    id: string,
    ctx: UserContext,
    request: RequestContext,
    endpoint: string,
  ): Promise<DocumentRow> {
    const row = await this.queryService.findOne(id, ctx);

    if (!row) {
      await this.recordDenial(ctx, request, endpoint, id, 'out_of_scope');
      throw this.notFound();
    }

    return row;
  }

  /** Same gate, but returns the entity for a write path. */
  async requireEntity(
    id: string,
    ctx: UserContext,
    request: RequestContext,
    endpoint: string,
  ): Promise<Document> {
    await this.requireRow(id, ctx, request, endpoint);

    const document = await this.repository.findOne({ where: { id } });
    if (!document) throw this.notFound();

    return document;
  }

  /** Refusal by policy rather than by scope — the document itself is visible. */
  async denyAction(
    ctx: UserContext,
    request: RequestContext,
    endpoint: string,
    documentId: string | null,
    reason: string,
  ): Promise<never> {
    await this.recordDenial(ctx, request, endpoint, documentId, reason);

    throw new AppException(
      'You do not have permission to perform this action.',
      HttpStatus.FORBIDDEN,
      DOCUMENT_ERROR.FORBIDDEN,
    );
  }

  notFound(): AppException {
    return new AppException(
      'Document not found.',
      HttpStatus.NOT_FOUND,
      DOCUMENT_ERROR.DOCUMENT_NOT_FOUND,
    );
  }

  private recordDenial(
    ctx: UserContext,
    request: RequestContext,
    endpoint: string,
    documentId: string | null,
    reason: string,
  ): Promise<void> {
    return this.activityLog.logSafely({
      actor: ctx.username,
      actorId: ctx.id,
      type: 'upload',
      action: ACTIVITY_ACTION.documentAccessDenied,
      target: documentId ?? '-',
      targetId: documentId,
      result: 'DENIED',
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { endpoint, reason },
    });
  }
}
