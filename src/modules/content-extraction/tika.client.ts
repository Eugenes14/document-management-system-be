import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Readable } from 'node:stream';
import type { DmsConfig } from '../../config/dms.config';

export type TikaOutcome =
  | { kind: 'DONE'; text: string }
  | { kind: 'NOT_APPLICABLE'; reason: string }
  | { kind: 'FAILED'; reason: string }
  | { kind: 'RETRY'; reason: string };

/**
 * Talks to an Apache Tika server, which handles every format the allow-list
 * accepts — including the legacy Office ones — and runs Tesseract itself for
 * scans and photos (spec section 10.2).
 *
 * Keeping it out of process is the point: OCR is CPU-bound Java work, and
 * doing it inside Node would block the event loop for the length of a scanned
 * PDF.
 */
@Injectable()
export class TikaClient {
  private readonly logger = new Logger(TikaClient.name);
  private readonly config: DmsConfig['tika'];

  constructor(configService: ConfigService) {
    this.config = configService.getOrThrow<DmsConfig>('dms').tika;
  }

  /**
   * `PDFOcrStrategy: auto` makes Tika read a PDF's text layer first and only
   * fall back to OCR for pages that come back nearly empty — a digital PDF is
   * parsed in milliseconds, a scan takes the slow path.
   */
  async extract(body: Readable, mimeType: string): Promise<TikaOutcome> {
    const url = `${this.config.url.replace(/\/$/, '')}/tika`;

    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          Accept: 'text/plain',
          'Content-Type': mimeType,
          'X-Tika-OCRLanguage': this.config.ocrLanguage,
          'X-Tika-PDFOcrStrategy': 'auto',
        },
        body: body as unknown as BodyInit,
        // Required whenever a request streams its body (Node's fetch).
        duplex: 'half',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      } as RequestInit);

      if (response.ok) {
        return { kind: 'DONE', text: await response.text() };
      }

      // 415: Tika has no parser for this type at all — retrying cannot help.
      if (response.status === 415) {
        return {
          kind: 'NOT_APPLICABLE',
          reason: 'Text cannot be extracted from this file type.',
        };
      }

      // 422: the file reached a parser and the parser refused it (encrypted
      // or corrupt). Also permanent.
      if (response.status === 422) {
        return {
          kind: 'FAILED',
          reason:
            'The file could not be read. It may be password-protected or corrupted.',
        };
      }

      this.logger.warn(`Tika responded with HTTP ${response.status}`);
      return {
        kind: 'RETRY',
        reason: `The text extraction service returned an error (HTTP ${response.status}).`,
      };
    } catch (error) {
      // Connection refused, DNS failure, or the request timed out — all of
      // which resolve themselves once Tika is back up. The raw cause goes to
      // the log; the stored reason is what the secretary reads in the UI.
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Tika request failed: ${detail}`);

      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      const minutes = Math.round(this.config.timeoutMs / 60_000);

      return {
        kind: 'RETRY',
        reason: timedOut
          ? `Reading the file took longer than ${minutes} minutes and was stopped.`
          : 'The text extraction service could not be reached.',
      };
    }
  }
}
