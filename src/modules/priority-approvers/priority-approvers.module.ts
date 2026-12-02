import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLogModule } from '../../common/activity/activity-log.module';
import { User } from '../users/entities/user.entity';
import { PriorityApprover } from './entities/priority-approver.entity';
import { PriorityApproversController } from './priority-approvers.controller';
import { PriorityApproversService } from './priority-approvers.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PriorityApprover, User]),
    ActivityLogModule,
  ],
  controllers: [PriorityApproversController],
  providers: [PriorityApproversService],
  exports: [PriorityApproversService],
})
export class PriorityApproversModule {}
