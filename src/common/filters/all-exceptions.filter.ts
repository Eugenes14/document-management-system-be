import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { HttpStatus, ReasonPhrases } from '../constants/http-status.constants';

/** Unique-violation codes per driver: Postgres, MySQL/MariaDB, SQL Server, SQLite, Oracle. */
const UNIQUE_VIOLATION_CODES = new Set([
  '23505',
  'ER_DUP_ENTRY',
  '1062',
  '2627',
  '2601',
  'SQLITE_CONSTRAINT_UNIQUE',
  'SQLITE_CONSTRAINT',
  'ORA-00001',
]);

function isUniqueViolation(exception: unknown): boolean {
  if (!(exception instanceof QueryFailedError)) return false;

  const driverError = exception.driverError as {
    code?: string | number;
    errno?: number;
  };

  return (
    UNIQUE_VIOLATION_CODES.has(String(driverError?.code)) ||
    UNIQUE_VIOLATION_CODES.has(String(driverError?.errno))
  );
}

/**
 * Multer rejects a bad upload before the handler ever runs, and its error is
 * not an HttpException — left alone it surfaces as an opaque 500. Mapped here
 * so an oversized file reports 413 FILE_TOO_LARGE like every other upload
 * failure (DMS section 14).
 */
const MULTER_ERRORS: Record<string, { status: number; code: string; message: string }> = {
  LIMIT_FILE_SIZE: {
    status: HttpStatus.REQUEST_TOO_LONG,
    code: 'FILE_TOO_LARGE',
    message: 'That file is larger than the upload limit.',
  },
  LIMIT_FILE_COUNT: {
    status: HttpStatus.BAD_REQUEST,
    code: 'FILE_REQUIRED',
    message: 'Only one file may be uploaded per request.',
  },
  LIMIT_UNEXPECTED_FILE: {
    status: HttpStatus.BAD_REQUEST,
    code: 'FILE_REQUIRED',
    message: 'The file must be sent in the "file" field.',
  },
};

function asMulterError(
  exception: unknown,
): { status: number; code: string; message: string } | null {
  if (!(exception instanceof Error) || exception.name !== 'MulterError') {
    return null;
  }

  const code = (exception as Error & { code?: string }).code ?? '';

  return (
    MULTER_ERRORS[code] ?? {
      status: HttpStatus.BAD_REQUEST,
      code: 'FILE_REQUIRED',
      message: 'The uploaded file could not be read.',
    }
  );
}

interface HttpExceptionBody {
  message?: string | string[];
  code?: string;
  details?: Record<string, unknown>;
  error?: string;
}

/**
 * Single global error envelope (§8.2): `{ success: false, message, code?, details? }`.
 * Never lets a raw stack trace or driver error reach the client — those are
 * logged here and replaced with a generic message.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const correlationId = (request as Request & { correlationId?: string })
      .correlationId;

    const { status, message, code, details } = this.resolve(exception);

    if (status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      this.logger.error(
        `[${correlationId ?? '-'}] ${request.method} ${request.originalUrl} -> ${status}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.warn(
        `[${correlationId ?? '-'}] ${request.method} ${request.originalUrl} -> ${status}: ${message}`,
      );
    }

    response.status(status).json({
      success: false,
      message,
      ...(code ? { code } : {}),
      ...(details ? { details } : {}),
    });
  }

  private resolve(exception: unknown): {
    status: number;
    message: string;
    code?: string;
    details?: Record<string, unknown>;
  } {
    const multerError = asMulterError(exception);
    if (multerError) return multerError;

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        return { status, message: body };
      }

      const { message, code, details, error } = body as HttpExceptionBody;

      if (
        status === Number(HttpStatus.UNPROCESSABLE_ENTITY) &&
        Array.isArray(message)
      ) {
        return {
          status,
          message: 'Validation failed. Check the highlighted fields.',
          code: code ?? 'VALIDATION_FAILED',
          details: { fields: message },
        };
      }

      return {
        status,
        message:
          (Array.isArray(message) ? message.join(', ') : message) ??
          error ??
          ReasonPhrases.INTERNAL_SERVER_ERROR,
        code,
        details,
      };
    }

    // A unique violation that got past a service's own check - a race between
    // two concurrent creates, or a column no service guards yet. Services
    // still do their own checks so the message can name the field; this only
    // stops the fallback from being an opaque 500 (and from leaking the
    // driver's constraint text).
    if (isUniqueViolation(exception)) {
      return {
        status: HttpStatus.CONFLICT,
        message: 'That value is already in use.',
        code: 'DUPLICATE_VALUE',
      };
    }

    // Unknown/driver/programming error — never leak it to the client.
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Something went wrong. Please try again later.',
    };
  }
}
