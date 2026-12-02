import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggerMiddleware } from './common/middleware/logger.middleware';
import {
  appConfig,
  databaseConfig,
  dmsConfig,
  jwtConfig,
  mailConfig,
  uploadConfig,
  validationSchema,
} from './config';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HealthModule } from './modules/health/health.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { ProfileModule } from './modules/profile/profile.module';
import { RolesModule } from './modules/roles/roles.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { UsersModule } from './modules/users/users.module';
import { DivisionModule } from './modules/division/division.module';
import { DirectorateModule } from './modules/directorate/directorate.module';
import { ContentExtractionModule } from './modules/content-extraction/content-extraction.module';
import { DocumentTypesModule } from './modules/document-types/document-types.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { AuditTrailModule } from './modules/audit-trail/audit-trail.module';
import { PriorityApproversModule } from './modules/priority-approvers/priority-approvers.module';
import { UserApprovalsModule } from './modules/user-approvals/user-approvals.module';
import { CounterPartyModule } from './modules/counter-party/counter-party.module';
import { BranchModule } from './modules/branch/branch.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AiSearchModule } from './modules/ai-search/ai-search.module';
import { AiSummaryModule } from './modules/ai-summary/ai-summary.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        appConfig,
        databaseConfig,
        jwtConfig,
        uploadConfig,
        dmsConfig,
        mailConfig,
      ],
      validationSchema,
    }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
    DatabaseModule,
    AuthModule,
    UsersModule,
    RolesModule,
    PermissionsModule,
    ProfileModule,
    DashboardModule,
    UploadsModule,
    HealthModule,
    DivisionModule,
    DirectorateModule,
    DocumentTypesModule,
    DocumentsModule,
    ContentExtractionModule,
    AuditTrailModule,
    PriorityApproversModule,
    UserApprovalsModule,
    CounterPartyModule,
    BranchModule,
    NotificationsModule,
    AiSearchModule,
    AiSummaryModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}



