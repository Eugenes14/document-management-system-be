
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class OllamaEmbeddingService {
  private readonly logger = new Logger(OllamaEmbeddingService.name);

  private readonly baseUrl =
    process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';

  private readonly model =
    process.env.OLLAMA_EMBEDDING_MODEL ?? 'all-minilm:latest';

  async embed(text: string): Promise<number[]> {
    const input = text.trim();

    if (!input) {
      throw new Error('Embedding input cannot be empty.');
    }

    const response = await fetch(`${this.baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        input,
      }),
      signal: AbortSignal.timeout(120_000),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(
        `Ollama embedding failed (${response.status}): ${detail}`,
      );
    }

    const result = (await response.json()) as {
      embeddings?: number[][];
    };

    const vector = result.embeddings?.[0];

    if (!vector?.length || vector.some((value) => !Number.isFinite(value))) {
      throw new Error('Ollama returned an invalid embedding vector.');
    }

    this.logger.debug(`Embedding generated: ${vector.length} dimensions.`);
    return vector;
  }
}
