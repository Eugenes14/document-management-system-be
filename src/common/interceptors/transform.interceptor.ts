import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface SuccessEnvelope<T> {
  success: true;
  message?: string;
  data: T;
}

/**
 * Wraps every 2xx payload in `{ success: true, data }` (§8.1). A controller
 * may return `{ message, data }` to set a custom message, or `null`/`undefined`
 * directly — both `delete`/`logout`/`password` handlers do this, and it lands
 * as `data: null`, never an empty body.
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  SuccessEnvelope<T>
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessEnvelope<T>> {
    return next.handle().pipe(
      map((payload) => {
        // A file download is the payload; wrapping it in the JSON envelope
        // would serialize the stream object instead of sending the bytes.
        if (payload instanceof StreamableFile) {
          return payload as unknown as SuccessEnvelope<T>;
        }

        if (
          payload !== null &&
          typeof payload === 'object' &&
          'data' in (payload as Record<string, unknown>) &&
          'message' in (payload as Record<string, unknown>)
        ) {
          const { message, data } = payload as unknown as {
            message?: string;
            data: T;
          };
          return { success: true, message, data };
        }

        return { success: true, data: (payload ?? null) as T };
      }),
    );
  }
}
