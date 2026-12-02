import { forwardRef, Module } from '@nestjs/common';
import { DocumentStorageModule } from '../storage/storage.module';
import { AiSearchModule } from '../ai-search/ai-search.module';
import { ExtractionWorker } from './extraction.worker';
import { TikaClient } from './tika.client';

@Module({
  imports: [
    DocumentStorageModule,
    forwardRef(() => AiSearchModule),
  ],
  providers: [TikaClient, ExtractionWorker],
  exports: [TikaClient],
})
export class ContentExtractionModule {}