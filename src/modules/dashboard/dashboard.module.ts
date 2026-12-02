import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ActivityLogModule } from '../../common/activity/activity-log.module';
import { DocumentsModule } from '../documents/documents.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { RolesModule } from '../roles/roles.module';
import { UsersModule } from '../users/users.module';
import { DashboardController } from './dashboard.controller';
import { DashboardDocumentsService } from './dashboard-documents.service';
import { DashboardService } from './dashboard.service';

/**
 * `DocumentsModule` is imported for `DocumentScopeService` alone: the document
 * dashboard must apply the very same scope expression the document list does,
 * and re-deriving it here is exactly the duplication R-21 exists to prevent.
 */
@Module({
  imports: [
    ConfigModule,
    UsersModule,
    RolesModule,
    PermissionsModule,
    ActivityLogModule,
    DocumentsModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService, DashboardDocumentsService],
})
export class DashboardModule {}
