import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLogModule } from '../../common/activity/activity-log.module';
import { Directorate } from '../directorate/entities/directorate.entity';
import { Division } from '../division/entities/division.entity';
import { RolesModule } from '../roles/roles.module';
import { UserApprovalsModule } from '../user-approvals/user-approvals.module';
import { User } from './entities/user.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Directorate, Division]),
    RolesModule,
    ActivityLogModule,
    UserApprovalsModule,
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
