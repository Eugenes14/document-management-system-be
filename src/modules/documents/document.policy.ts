import { Injectable } from '@nestjs/common';
import { DOCUMENT_ERROR } from '../../common/constants/document.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { AppException } from '../../common/exceptions/app.exception';
import { ROLES } from '../../common/constants/role.constants';
import { hasPermission, hasRole, type UserContext } from './user-context';

export interface DocumentActions {
  canView: boolean;
  canPreview: boolean;
  canDownload: boolean;
  canPrint: boolean;
  canEdit: boolean;
  canUploadVersion: boolean;
  /** Swap the file of an existing version in place. */
  canReplaceVersion: boolean;
  /** Add or remove attachments on a version — same gate as a new version. */
  canManageAttachments: boolean;
  canDelete: boolean;
  canViewVersions: boolean;
  canSendEmail: boolean;
}

/**
 * What the caller may *do*, as opposed to which rows they may reach
 * (`DocumentScopeService`). Both gates apply to every write.
 *
 * Every write is Secretary-only, which is the "one door" rule the whole module
 * is built around (R-11): directors, division and department heads who own a
 * document send it to the Secretary by email, and she uploads it. The role
 * check sits alongside the permission check on purpose — granting
 * `document.create` to another role through the role/permission screen must
 * not quietly open a second door.
 *
 * A user holding Secretary plus another role keeps the Secretary rights, since
 * both role sets are unioned (R-14).
 */
@Injectable()
export class DocumentPolicy {
  private isSecretary(ctx: UserContext): boolean {
    return hasRole(ctx, ROLES.SEKRETARIS);
  }

  canCreate(ctx: UserContext): boolean {
    return (
      this.isSecretary(ctx) && hasPermission(ctx, PERMISSIONS.DOCUMENT_CREATE)
    );
  }

  canUpdate(ctx: UserContext): boolean {
    return (
      this.isSecretary(ctx) && hasPermission(ctx, PERMISSIONS.DOCUMENT_UPDATE)
    );
  }

  canDelete(ctx: UserContext): boolean {
    return (
      this.isSecretary(ctx) && hasPermission(ctx, PERMISSIONS.DOCUMENT_DELETE)
    );
  }

  canUploadVersion(ctx: UserContext): boolean {
    return (
      this.isSecretary(ctx) &&
      hasPermission(ctx, PERMISSIONS.DOCUMENT_VERSION_CREATE)
    );
  }

  canReplaceVersion(ctx: UserContext): boolean {
    return (
      this.isSecretary(ctx) &&
      hasPermission(ctx, PERMISSIONS.DOCUMENT_VERSION_UPDATE)
    );
  }

  canRetryExtraction(ctx: UserContext): boolean {
    return (
      this.isSecretary(ctx) &&
      hasPermission(ctx, PERMISSIONS.DOCUMENT_EXTRACTION_RETRY)
    );
  }

  /** The expiring-documents report; the rows themselves are still scoped. */
  canViewReport(ctx: UserContext): boolean {
    return hasPermission(ctx, PERMISSIONS.DOCUMENT_REPORT_VIEW);
  }

  /** Throws 403 when a list/export asks for the report filter without the permission. */
  assertCanViewReport(ctx: UserContext, expiringWithinDays?: number): void {
    if (expiringWithinDays && !this.canViewReport(ctx)) {
      throw new AppException(
        'You do not have access to the expiry report.',
        HttpStatus.FORBIDDEN,
        DOCUMENT_ERROR.FORBIDDEN,
      );
    }
  }

  canReadVersions(ctx: UserContext): boolean {
    return hasPermission(ctx, PERMISSIONS.DOCUMENT_VERSION_READ);
  }

  /**
   * Not Secretary-gated like the writes above: sending a copy by email is
   * equivalent to downloading it and forwarding it by hand, so it follows the
   * same permission as `canDownload` rather than the "one door" write rule.
   */
  canSendEmail(ctx: UserContext): boolean {
    return hasPermission(ctx, PERMISSIONS.DOCUMENT_SEND_EMAIL);
  }

  canManageDocumentTypes(ctx: UserContext): boolean {
    return hasPermission(ctx, PERMISSIONS.DOCUMENT_TYPE_CREATE);
  }

  /**
   * Drives the per-row buttons the dashboard renders. The document is already
   * inside the caller's scope by the time this runs, so only the action side
   * is in question here.
   */
  buildActions(ctx: UserContext, previewable: boolean): DocumentActions {
    return {
      canView: hasPermission(ctx, PERMISSIONS.DOCUMENT_READ),
      canPreview:
        previewable && hasPermission(ctx, PERMISSIONS.DOCUMENT_PREVIEW),
      canDownload: hasPermission(ctx, PERMISSIONS.DOCUMENT_DOWNLOAD),
      canPrint: hasPermission(ctx, PERMISSIONS.DOCUMENT_PRINT),
      canEdit: this.canUpdate(ctx),
      canUploadVersion: this.canUploadVersion(ctx),
      canReplaceVersion: this.canReplaceVersion(ctx),
      canManageAttachments: this.canUploadVersion(ctx),
      canDelete: this.canDelete(ctx),
      canViewVersions: this.canReadVersions(ctx),
      canSendEmail: this.canSendEmail(ctx),
    };
  }
}
