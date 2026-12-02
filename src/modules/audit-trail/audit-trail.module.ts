import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../../common/activity/activity-log.module';
import { AuditTrailController } from './audit-trail.controller';

@Module({
  imports: [ActivityLogModule],
  controllers: [AuditTrailController],
})
export class AuditTrailModule {}
