import { HttpException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { RequestContext } from '../documents/document-access.service';
import { DocumentAccessService } from '../documents/document-access.service';
import type { DocumentRow } from '../documents/document.serializer';
import type { UserContext } from '../documents/user-context';
import { OllamaEmbeddingService } from './ollama-embedding.service';
import { QdrantService } from './qdrant.service';

type SearchPayload = {
  documentId?: unknown;
  versionId?: unknown;
  chunkIndex?: unknown;
  text?: unknown;
};

@Injectable()
export class AiSearchService {
  constructor(
    private readonly embeddings: OllamaEmbeddingService,
    private readonly qdrant: QdrantService,
    private readonly documentAccess: DocumentAccessService,
  ) {}

  private chunkText(
    text: string,
    chunkSize = 1200,
    overlap = 150,
  ): string[] {
    const normalized = text.replace(/\s+/g, ' ').trim();
    if (!normalized) return [];

    const chunks: string[] = [];
    let start = 0;

    while (start < normalized.length) {
      const end = Math.min(start + chunkSize, normalized.length);
      const chunk = normalized.slice(start, end).trim();

      if (chunk) chunks.push(chunk);
      if (end === normalized.length) break;

      start = end - overlap;
    }

    return chunks;
  }

  private pointId(versionId: string, chunkIndex: number): string {
    const hex = createHash('sha256')
      .update(`${versionId}:${chunkIndex}`)
      .digest('hex')
      .slice(0, 32)
      .split('');

    hex[12] = '5';
    hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);

    const value = hex.join('');
    return [
      value.slice(0, 8),
      value.slice(8, 12),
      value.slice(12, 16),
      value.slice(16, 20),
      value.slice(20),
    ].join('-');
  }

  async indexText(
    documentId: string,
    versionId: string,
    text: string,
  ): Promise<number> {
    const chunks = this.chunkText(text);
    if (!chunks.length) return 0;

    const firstVector = await this.embeddings.embed(chunks[0]);
    await this.qdrant.ensureCollection(firstVector.length);

    const points = [];

    for (let index = 0; index < chunks.length; index++) {
      const vector =
        index === 0
          ? firstVector
          : await this.embeddings.embed(chunks[index]);

      points.push({
        id: this.pointId(versionId, index),
        vector,
        payload: {
          documentId,
          versionId,
          chunkIndex: index,
          text: chunks[index],
        },
      });
    }

    await this.qdrant.upsert(points);
    return points.length;
  }

  async searchSimilar(
    query: string,
    limit = 10,
  ): Promise<Array<{ id: string; score: number; payload?: unknown }>> {
    const vector = await this.embeddings.embed(query);
    await this.qdrant.ensureCollection(vector.length);
    return this.qdrant.search(vector, limit);
  }

  async searchDocuments(
    query: string,
    limit: number,
    ctx: UserContext,
    request: RequestContext,
  ) {
    const hits = await this.searchSimilar(
      query,
      Math.min(limit * 5, 100),
    );

    const checkedDocuments = new Map<string, DocumentRow | null>();
    const results: Array<{
      document: {
        id: string;
        nama: string;
        nomor: string;
        category: string;
        jenis: string;
        status: string;
        versionId: string;
        versionNo: number;
      };
      score: number;
      snippet: string;
      chunkIndex: number;
    }> = [];

    for (const hit of hits) {
      const payload = hit.payload as SearchPayload | undefined;

      if (
        typeof payload?.documentId !== 'string' ||
        typeof payload.versionId !== 'string' ||
        typeof payload.text !== 'string'
      ) {
        continue;
      }

      const documentId = payload.documentId;
      let row = checkedDocuments.get(documentId);

      if (row === undefined) {
        try {
          row = await this.documentAccess.requireRow(
            documentId,
            ctx,
            request,
            'POST /ai-search',
          );
          checkedDocuments.set(documentId, row);
        } catch (error) {
          if (
            error instanceof HttpException &&
            error.getStatus() === 404
          ) {
            checkedDocuments.set(documentId, null);
            continue;
          }

          throw error;
        }
      }

      if (!row) continue;

      // Only return chunks belonging to the currently active version.
      if (row.version_id !== payload.versionId) continue;

      // Qdrant returns hits by similarity, so the first matching chunk
      // for a document is its highest-scoring chunk.
      if (results.some((item) => item.document.id === documentId)) {
        continue;
      }

      results.push({
        document: {
          id: row.id,
          nama: row.nama,
          nomor: row.nomor,
          category: row.category,
          jenis: row.jenis_name,
          status: row.status,
          versionId: row.version_id,
          versionNo: row.version_no,
        },
        score: hit.score,
        snippet: payload.text.slice(0, 500),
        chunkIndex:
          typeof payload.chunkIndex === 'number'
            ? payload.chunkIndex
            : 0,
      });

      if (results.length >= limit) break;
    }

    return {
      query,
      total: results.length,
      data: results,
    };
  }
}