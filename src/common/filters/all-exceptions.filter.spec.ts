import { Logger, NotFoundException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { AppException } from '../exceptions/app.exception';
import { HttpStatus } from '../constants/http-status.constants';

interface CapturedResponse {
  status: number;
  body: Record<string, unknown>;
}

function makeHost(captured: Partial<CapturedResponse>): ArgumentsHost {
  const response = {
    status(code: number) {
      captured.status = code;
      return this;
    },
    json(body: Record<string, unknown>) {
      captured.body = body;
      return this;
    },
  };

  return {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => ({ method: 'POST', originalUrl: '/api/users' }),
    }),
  } as unknown as ArgumentsHost;
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  beforeAll(() => {
    // The filter logs every handled exception; keep the test output readable.
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterAll(() => jest.restoreAllMocks());

  it('maps a Postgres unique violation to 409 DUPLICATE_VALUE', () => {
    const captured: Partial<CapturedResponse> = {};
    const driverError = Object.assign(new Error('duplicate key value'), {
      code: '23505',
      detail: 'Key (email)=(ada@example.com) already exists.',
    });

    filter.catch(
      new QueryFailedError('INSERT INTO users ...', [], driverError),
      makeHost(captured),
    );

    expect(captured.status).toBe(HttpStatus.CONFLICT);
    expect(captured.body).toEqual({
      success: false,
      message: 'That value is already in use.',
      code: 'DUPLICATE_VALUE',
    });
  });

  it('maps a MySQL unique violation the same way', () => {
    const captured: Partial<CapturedResponse> = {};
    const driverError = Object.assign(new Error('Duplicate entry'), {
      code: 'ER_DUP_ENTRY',
      errno: 1062,
    });

    filter.catch(
      new QueryFailedError('INSERT ...', [], driverError),
      makeHost(captured),
    );

    expect(captured.status).toBe(HttpStatus.CONFLICT);
  });

  it('never leaks the driver message or the failing SQL', () => {
    const captured: Partial<CapturedResponse> = {};
    const driverError = Object.assign(new Error('duplicate key value'), {
      code: '23505',
      detail: 'Key (email)=(ada@example.com) already exists.',
    });

    filter.catch(
      new QueryFailedError(
        'INSERT INTO users (email) VALUES ($1)',
        [],
        driverError,
      ),
      makeHost(captured),
    );

    const serialized = JSON.stringify(captured.body);
    expect(serialized).not.toContain('ada@example.com');
    expect(serialized).not.toContain('INSERT INTO');
    expect(serialized).not.toContain('23505');
  });

  it('falls back to a generic 500 for any other driver error', () => {
    const captured: Partial<CapturedResponse> = {};
    const driverError = Object.assign(new Error('connection terminated'), {
      code: '08006',
    });

    filter.catch(
      new QueryFailedError('SELECT 1', [], driverError),
      makeHost(captured),
    );

    expect(captured.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(captured.body).toMatchObject({
      success: false,
      message: 'Something went wrong. Please try again later.',
    });
  });

  it('keeps the machine-readable code from an AppException', () => {
    const captured: Partial<CapturedResponse> = {};

    filter.catch(
      new AppException(
        'That email is already in use.',
        HttpStatus.CONFLICT,
        'EMAIL_TAKEN',
      ),
      makeHost(captured),
    );

    expect(captured.status).toBe(HttpStatus.CONFLICT);
    expect(captured.body).toEqual({
      success: false,
      message: 'That email is already in use.',
      code: 'EMAIL_TAKEN',
    });
  });

  it('passes a plain Nest exception through as the standard envelope', () => {
    const captured: Partial<CapturedResponse> = {};

    filter.catch(new NotFoundException('User not found.'), makeHost(captured));

    expect(captured.status).toBe(HttpStatus.NOT_FOUND);
    expect(captured.body).toMatchObject({
      success: false,
      message: 'User not found.',
    });
  });
});
