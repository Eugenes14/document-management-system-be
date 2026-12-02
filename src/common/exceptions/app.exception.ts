import { HttpException } from '@nestjs/common';

/**
 * The one way to throw a domain error with a machine-readable `code`
 * (§8.2, §9.4). `AllExceptionsFilter` reads `code`/`details` off the
 * response body this produces.
 */
export class AppException extends HttpException {
  constructor(
    message: string,
    status: number,
    code?: string,
    details?: Record<string, unknown>,
  ) {
    super({ message, code, details }, status);
  }
}
