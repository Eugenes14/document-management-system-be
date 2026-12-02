import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { TypeOrmModule } from '@nestjs/typeorm';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import * as path from 'node:path';
import { ActivityLogModule } from '../../common/activity/activity-log.module';
import type { DmsConfig } from '../../config/dms.config';
import { Branch } from '../branch/entities/branch.entity';
import { ContentExtractionModule } from '../content-extraction/content-extraction.module';
import { CounterParty } from '../counter-party/entities/counter-party.entity';
import { Directorate } from '../directorate/entities/directorate.entity';
import { Division } from '../division/entities/division.entity';
import { DocumentTypesModule } from '../document-types/document-types.module';
import { MailModule } from '../mail/mail.module';
import { DocumentStorageModule } from '../storage/storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentAccessService } from './document-access.service';
import { DocumentAttachmentsService } from './document-attachments.service';
import { DocumentEmailService } from './document-email.service';
import { DocumentEmailWorker } from './document-email.worker';
import { DocumentExportService } from './document-export.service';
import { DocumentLifecycleWorker } from './document-lifecycle.worker';
import { DocumentFileService } from './document-file.service';
import { DocumentQueryService } from './document-query.service';
import { DocumentScopeService } from './document-scope.service';
import { DocumentVersionsService } from './document-versions.service';
import { DocumentPolicy } from './document.policy';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { Document } from './entities/document.entity';
import { DocumentEmailDelivery } from './entities/document-email-delivery.entity';
import { DocumentVersion } from './entities/document-version.entity';
import { DocumentVersionAttachment } from './entities/document-version-attachment.entity';
import { DocumentExpiryReminder } from './entities/document-expiry-reminder.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Document,
      DocumentVersion,
      DocumentVersionAttachment,
      DocumentExpiryReminder,
      DocumentEmailDelivery,
      Directorate,
      Division,
      Branch,
      CounterParty,
    ]),
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dms = configService.getOrThrow<DmsConfig>('dms');
        const tmpDir = path.resolve(dms.tmpDir);
        mkdirSync(tmpDir, { recursive: true });

        return {
          storage: diskStorage({
            destination: tmpDir,
            filename: (_req, _file, callback) =>
              callback(null, randomUUID()),
          }),
          limits: {
            fileSize: dms.maxFileSizeMb * 1024 * 1024,
            files: 1 + dms.maxAttachments,
          },
        };
      },
    }),
    ActivityLogModule,
    DocumentTypesModule,
    DocumentStorageModule,
    forwardRef(() => ContentExtractionModule),
    MailModule,
    NotificationsModule,
  ],
  controllers: [DocumentsController],
  providers: [
    DocumentsService,
    DocumentVersionsService,
    DocumentAttachmentsService,
    DocumentExportService,
    DocumentQueryService,
    DocumentScopeService,
    DocumentAccessService,
    DocumentFileService,
    DocumentPolicy,
    DocumentEmailService,
    DocumentEmailWorker,
    DocumentLifecycleWorker,
  ],
  exports: [
    DocumentsService,
    DocumentScopeService,
    DocumentAccessService,
  ],
})
export class DocumentsModule {}
