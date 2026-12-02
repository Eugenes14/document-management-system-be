import { Module } from '@nestjs/common';

import { TypeOrmModule } from '@nestjs/typeorm';

import { ActivityLogModule } from '../../common/activity/activity-log.module';

import { Division } from './entities/division.entity';

import { DivisionController } from './division.controller';

import { DivisionService } from './division.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Division]),
    ActivityLogModule,
  ],
  controllers: [DivisionController],
  providers: [DivisionService],
  exports: [DivisionService],
})
export class DivisionModule {}