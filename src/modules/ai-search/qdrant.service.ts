
import { Injectable } from '@nestjs/common';

@Injectable()
export class QdrantService {
  private readonly baseUrl =
    process.env.QDRANT_URL ?? 'http://localhost:6333';

  private readonly collection =
    process.env.QDRANT_COLLECTION ?? 'dms_document_chunks';

  private async request(
    path: string,
    init?: RequestInit,
  ): Promise<any> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
      signal: init?.signal ?? AbortSignal.timeout(30_000),
    });

    const body = await response.text();

    if (!response.ok) {
      throw new Error(
        `Qdrant request failed (${response.status}): ${body}`,
      );
    }

    return body ? JSON.parse(body) : null;
  }

  async ensureCollection(vectorSize: number): Promise<void> {
    const collectionPath =
      `/collections/${encodeURIComponent(this.collection)}`;

    const verifyCollectionSize = async (): Promise<void> => {
      const detail = await this.request(collectionPath);
      const existingSize =
        detail.result?.config?.params?.vectors?.size;

      if (existingSize !== vectorSize) {
        throw new Error(
          `Qdrant collection dimension mismatch: expected ${vectorSize}, found ${existingSize}.`,
        );
      }
    };

    const result = await this.request('/collections');
    const exists = (result.collections ?? []).some(
      (item: { name: string }) => item.name === this.collection,
    );

    if (exists) {
      await verifyCollectionSize();
      return;
    }

    try {
      await this.request(collectionPath, {
        method: 'PUT',
        body: JSON.stringify({
          vectors: {
            size: vectorSize,
            distance: 'Cosine',
          },
        }),
      });
    } catch (error) {
      const isAlreadyCreated =
        error instanceof Error &&
        error.message.includes('(409)') &&
        error.message.includes('already exists');

      if (!isAlreadyCreated) {
        throw error;
      }
    }

    await verifyCollectionSize();
  }

  async upsert(
    points: Array<{
      id: string;
      vector: number[];
      payload: Record<string, string | number | boolean>;
    }>,
  ): Promise<void> {
    if (!points.length) return;

    await this.request(
      `/collections/${encodeURIComponent(this.collection)}/points?wait=true`,
      {
        method: 'PUT',
        body: JSON.stringify({ points }),
      },
    );
  }

  async search(
    vector: number[],
    limit = 10,
  ): Promise<Array<{ id: string; score: number; payload?: unknown }>> {
    const result = await this.request(
      `/collections/${encodeURIComponent(this.collection)}/points/search`,
      {
        method: 'POST',
        body: JSON.stringify({
          vector,
          limit,
          with_payload: true,
          with_vector: false,
        }),
      },
    );

    return (result.result ?? []).map(
      (point: {
        id: string | number;
        score: number;
        payload?: unknown;
      }) => ({
        id: String(point.id),
        score: point.score,
        payload: point.payload,
      }),
    );
  }
}

