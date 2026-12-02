import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileFieldsInterceptor,
  FileInterceptor,
  FilesInterceptor,
} from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import type { RequestContext } from './document-access.service';
import { DocumentAttachmentsService } from './document-attachments.service';
import { DocumentEmailService } from './document-email.service';
import { DocumentExportService } from './document-export.service';
import { DocumentVersionsService } from './document-versions.service';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto } from './dto/create-document.dto';
import { ExportDocumentsQueryDto } from './dto/export-documents-query.dto';
import { ListDocumentsQueryDto } from './dto/list-documents-query.dto';
import { SendDocumentEmailDto } from './dto/send-email.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import {
  PrintLogDto,
  UploadVersionDto,
  VersionQueryDto,
} from './dto/version.dto';
import { toUserContext } from './user-context';

/**
 * `req.ip` is only the real client address once Express is told which proxies
 * to trust — see `TRUST_PROXY` in `main.ts`. Without it every audit row would
 * record the reverse proxy (spec section 13).
 */
function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

/**
 * Upper bound multer applies per field while parsing. The configured
 * `DMS_MAX_ATTACHMENTS` (enforced by the module-wide `files` limit and again
 * in the service) is the real cap; this only has to be at least as large.
 */
const ATTACHMENT_FIELD_MAX = 50;

/** Multipart shape of an upload: one main file plus optional attachments. */
interface UploadFields {
  file?: Express.Multer.File[];
  attachments?: Express.Multer.File[];
}

@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly versions: DocumentVersionsService,
    private readonly emails: DocumentEmailService,
    private readonly attachments: DocumentAttachmentsService,
    private readonly exporter: DocumentExportService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  list(
    @Query() query: ListDocumentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documents.list(query, toUserContext(user));
  }

  /** The filtered list (every page) as an Excel file. Declared before `:id`. */
  @Get('export')
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  async export(
    @Query() query: ExportDocumentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { file, headers } = await this.exporter.exportToExcel(
      query,
      toUserContext(user),
      requestContext(req),
    );

    res.set(headers);
    return file;
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.documents.findOne(id, toUserContext(user), requestContext(req));
  }

  /**
   * Multer streams the upload to `DMS_TMP_DIR` rather than into memory — a
   * 100 MB file held as a Buffer would take the process down under any real
   * concurrency (spec section 8.3). The limits are set once, module-wide.
   */
  @Post()
  @ApiConsumes('multipart/form-data')
  @RequirePermissions(PERMISSIONS.DOCUMENT_CREATE)
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'file', maxCount: 1 },
      { name: 'attachments', maxCount: ATTACHMENT_FIELD_MAX },
    ]),
  )
  create(
    @Body() dto: CreateDocumentDto,
    @UploadedFiles() files: UploadFields | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.documents.create(
      dto,
      files?.file?.[0],
      files?.attachments ?? [],
      toUserContext(user),
      requestContext(req),
    );
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.DOCUMENT_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.documents.update(
      id,
      dto,
      toUserContext(user),
      requestContext(req),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.DOCUMENT_DELETE)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.documents.remove(id, toUserContext(user), requestContext(req));
  }

  @Get(':id/versions')
  @RequirePermissions(PERMISSIONS.DOCUMENT_VERSION_READ)
  listVersions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.versions.list(id, toUserContext(user), requestContext(req));
  }

  @Post(':id/versions')
  @ApiConsumes('multipart/form-data')
  @RequirePermissions(PERMISSIONS.DOCUMENT_VERSION_CREATE)
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'file', maxCount: 1 },
      { name: 'attachments', maxCount: ATTACHMENT_FIELD_MAX },
    ]),
  )
  uploadVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadVersionDto,
    @UploadedFiles() files: UploadFields | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.versions.upload(
      id,
      dto,
      files?.file?.[0],
      files?.attachments ?? [],
      toUserContext(user),
      requestContext(req),
    );
  }

  /** Swaps the file of an existing version; the old file is deleted. */
  @Put(':id/versions/:versionId/file')
  @ApiConsumes('multipart/form-data')
  @RequirePermissions(PERMISSIONS.DOCUMENT_VERSION_UPDATE)
  @UseInterceptors(FileInterceptor('file'))
  replaceVersionFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.versions.replaceFile(
      id,
      versionId,
      file,
      toUserContext(user),
      requestContext(req),
    );
  }

  @Post(':id/versions/:versionId/attachments')
  @ApiConsumes('multipart/form-data')
  @RequirePermissions(PERMISSIONS.DOCUMENT_VERSION_CREATE)
  @UseInterceptors(FilesInterceptor('attachments', ATTACHMENT_FIELD_MAX))
  addAttachments(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.attachments.add(
      id,
      versionId,
      files ?? [],
      toUserContext(user),
      requestContext(req),
    );
  }

  @Delete(':id/versions/:versionId/attachments/:attachmentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.DOCUMENT_VERSION_CREATE)
  async removeAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.attachments.remove(
      id,
      versionId,
      attachmentId,
      toUserContext(user),
      requestContext(req),
    );
  }

  @Get(':id/versions/:versionId/attachments/:attachmentId/preview')
  @RequirePermissions(PERMISSIONS.DOCUMENT_PREVIEW)
  async previewAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { file, headers } = await this.attachments.open(
      id,
      versionId,
      attachmentId,
      'inline',
      toUserContext(user),
      requestContext(req),
    );

    res.set(headers);
    return file;
  }

  @Get(':id/versions/:versionId/attachments/:attachmentId/download')
  @RequirePermissions(PERMISSIONS.DOCUMENT_DOWNLOAD)
  async downloadAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { file, headers } = await this.attachments.open(
      id,
      versionId,
      attachmentId,
      'attachment',
      toUserContext(user),
      requestContext(req),
    );

    res.set(headers);
    return file;
  }

  @Get(':id/preview')
  @RequirePermissions(PERMISSIONS.DOCUMENT_PREVIEW)
  async preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: VersionQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { file, headers } = await this.versions.preview(
      id,
      query.versionId,
      toUserContext(user),
      requestContext(req),
    );

    res.set(headers);
    return file;
  }

  @Get(':id/download')
  @RequirePermissions(PERMISSIONS.DOCUMENT_DOWNLOAD)
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: VersionQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { file, headers } = await this.versions.download(
      id,
      query.versionId,
      toUserContext(user),
      requestContext(req),
    );

    res.set(headers);
    return file;
  }

  @Post(':id/print-log')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.DOCUMENT_PRINT)
  async logPrint(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PrintLogDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.versions.logPrint(
      id,
      dto.versionId,
      toUserContext(user),
      requestContext(req),
    );
  }

  @Post(':id/versions/:versionId/extraction/retry')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.DOCUMENT_EXTRACTION_RETRY)
  async retryExtraction(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.versions.retryExtraction(
      id,
      versionId,
      toUserContext(user),
      requestContext(req),
    );
  }

  /**
   * Queues the email rather than sending it inline — `DocumentEmailWorker`
   * does the actual SMTP call, so an unreachable mail server never makes this
   * request hang.
   */
  @Post(':id/send-email')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PERMISSIONS.DOCUMENT_SEND_EMAIL)
  sendEmail(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendDocumentEmailDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.emails.sendEmail(
      id,
      dto,
      toUserContext(user),
      requestContext(req),
    );
  }

  @Get(':id/email-deliveries')
  @RequirePermissions(PERMISSIONS.DOCUMENT_SEND_EMAIL)
  listEmailDeliveries(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.emails.listDeliveries(
      id,
      toUserContext(user),
      requestContext(req),
    );
  }

  @Get(':id/email-deliveries/:deliveryId')
  @RequirePermissions(PERMISSIONS.DOCUMENT_SEND_EMAIL)
  findEmailDelivery(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('deliveryId', ParseUUIDPipe) deliveryId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.emails.findDelivery(
      id,
      deliveryId,
      toUserContext(user),
      requestContext(req),
    );
  }
}
