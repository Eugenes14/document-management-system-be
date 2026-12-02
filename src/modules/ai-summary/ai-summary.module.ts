
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentsModule } from '../documents/documents.module';
import { DocumentVersion } from '../documents/entities/document-version.entity';
import { Document } from '../documents/entities/document.entity';
import { AiSummaryController } from './ai-summary.controller';
import { AiSummaryService } from './ai-summary.service';

@Module({
  imports: [
    DocumentsModule,
    TypeOrmModule.forFeature([Document, DocumentVersion]),
  ],
  controllers: [AiSummaryController],
  providers: [AiSummaryService],
})
export class AiSummaryModule {}
