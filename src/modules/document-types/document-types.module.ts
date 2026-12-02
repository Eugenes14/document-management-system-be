import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentType } from './entities/document-type.entity';
import { ActivityLogModule } from '../../common/activity/activity-log.module';
import { DocumentTypesController } from './document-types.controller';
import { DocumentTypeService } from './document-types.service';

@Module({
  imports: [TypeOrmModule.forFeature([DocumentType]), ActivityLogModule],
  controllers: [DocumentTypesController],
  providers: [DocumentTypeService],
  exports: [DocumentTypeService],
})
export class DocumentTypesModule {}
