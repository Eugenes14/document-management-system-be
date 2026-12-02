import { Module } from '@nestjs/common';
import { DirectorateService } from './directorate.service';
import { DirectorateController } from './directorate.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Directorate } from './entities/directorate.entity';
import { ActivityLogModule } from '../../common/activity/activity-log.module';

@Module({
  imports: [TypeOrmModule.forFeature([Directorate]), ActivityLogModule],
  controllers: [DirectorateController],
  providers: [DirectorateService],
  exports: [DirectorateService],
})
export class DirectorateModule {}
