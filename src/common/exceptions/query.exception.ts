import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

const PG_ERROR_MAP: Record<string, { status: number; code: string; message: string }> = {
    '23505': { status: HttpStatus.CONFLICT, code: 'DUPLICATE_ENTRY', message: 'Data already exists.' },
    '23503': { status: HttpStatus.BAD_REQUEST, code: 'INVALID_REFERENCE', message: 'Referenced data not found.' },
};

@Catch(QueryFailedError)
export class QueryFailedFilter implements ExceptionFilter {
    catch(exception: QueryFailedError & { driverError?: { code?: string } }, host: ArgumentsHost) {
        const res = host.switchToHttp().getResponse<Response>();
        const mapped = PG_ERROR_MAP[exception.driverError?.code ?? ''];

        if (!mapped) {
            return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
                statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
                message: 'Internal server error',
            });
        }

        return res.status(mapped.status).json({
            statusCode: mapped.status,
            code: mapped.code,
            message: mapped.message,
        });
    }
}