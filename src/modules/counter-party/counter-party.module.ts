import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLogModule } from '../../common/activity/activity-log.module';
import { CounterPartyController } from './counter-party.controller';
import { CounterPartyService } from './counter-party.service';
import { CounterParty } from './entities/counter-party.entity';

@Module({
  imports: [TypeOrmModule.forFeature([CounterParty]), ActivityLogModule],
  controllers: [CounterPartyController],
  providers: [CounterPartyService],
  exports: [CounterPartyService],
})
export class CounterPartyModule {}
