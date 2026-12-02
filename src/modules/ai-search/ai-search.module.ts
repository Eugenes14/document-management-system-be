import { forwardRef, Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { AiSearchController } from './ai-search.controller';
import { AiSearchService } from './ai-search.service';
import { OllamaEmbeddingService } from './ollama-embedding.service';
import { QdrantService } from './qdrant.service';

@Module({
  imports: [forwardRef(() => DocumentsModule)],
  controllers: [AiSearchController],
  providers: [
    AiSearchService,
    OllamaEmbeddingService,
    QdrantService,
  ],
  exports: [AiSearchService],
})
export class AiSearchModule {}