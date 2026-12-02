import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLogModule } from '../../common/activity/activity-log.module';
import { MailModule } from '../mail/mail.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PriorityApprover } from '../priority-approvers/entities/priority-approver.entity';
import { User } from '../users/entities/user.entity';
import { ApproverGuard } from './approver.guard';
import { UserApprovalRequest } from './entities/user-approval-request.entity';
import { UserApprovalStep } from './entities/user-approval-step.entity';
import { UserApprovalMailer } from './user-approval.mailer';
import { UserApprovalsController } from './user-approvals.controller';
import { UserApprovalsService } from './user-approvals.service';

/**
 * Deliberately does not import `UsersModule`: `UsersModule` imports this one
 * (user create/update opens approval requests), so the `User` repository is
 * used directly here to keep the dependency one-way.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserApprovalRequest,
      UserApprovalStep,
      PriorityApprover,
      User,
    ]),
    ActivityLogModule,
    MailModule,
    NotificationsModule,
  ],
  controllers: [UserApprovalsController],
  providers: [UserApprovalsService, UserApprovalMailer, ApproverGuard],
  exports: [UserApprovalsService],
})
export class UserApprovalsModule {}
