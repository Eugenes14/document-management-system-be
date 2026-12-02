import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { HttpStatus } from '../constants/http-status.constants';
import type { AuthenticatedUser } from '../types/authenticated-user.interface';

const CORRELATION_HEADER = 'x-request-id';
const EXCLUDED_PREFIXES = ['/api/health', '/api/docs', '/favicon.ico'];

/**
 * Applied to every route in `AppModule.configure()`. Logs on `res.on('finish')`
 * so the final status code and duration are known, and echoes the correlation
 * id back so client and server logs can be joined.
 *
 * Bodies are never logged here — see §11 of backend-requirement.md.
 */
@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(
    request: Request & { correlationId?: string; user?: AuthenticatedUser },
    response: Response,
    next: NextFunction,
  ): void {
    if (
      EXCLUDED_PREFIXES.some((prefix) => request.originalUrl.startsWith(prefix))
    ) {
      next();
      return;
    }

    const correlationId =
      (request.headers[CORRELATION_HEADER] as string | undefined) ??
      randomUUID();
    request.correlationId = correlationId;
    response.setHeader('X-Request-Id', correlationId);

    const start = process.hrtime.bigint();

    response.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      const { statusCode } = response;
      const contentLength = String(response.getHeader('content-length') ?? 0);
      const userAgent = String(request.headers['user-agent'] ?? '-');
      const line = `[${correlationId}] ${request.method} ${request.originalUrl} ${statusCode} ${durationMs.toFixed(1)}ms ${contentLength}b user=${request.user?.sub ?? '-'} ip=${request.ip} ua="${userAgent}"`;

      if (statusCode >= Number(HttpStatus.INTERNAL_SERVER_ERROR))
        this.logger.error(line);
      else if (statusCode >= Number(HttpStatus.BAD_REQUEST))
        this.logger.warn(line);
      else this.logger.log(line);
    });

    next();
  }
}
