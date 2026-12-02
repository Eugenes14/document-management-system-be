/* eslint-disable @typescript-eslint/no-unsafe-assignment -- `expect.any(...)` / `expect.objectContaining(...)` are typed `any` by @types/jest; assigning them into a matcher object literal is the standard Jest pattern, not unsafe code. */
import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import type { ErrorHttpStatusCode } from '@nestjs/common/utils/http-error-by-code.util';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { HttpStatus } from '../src/common/constants/http-status.constants';

interface Envelope<T> {
  success: boolean;
  message?: string;
  code?: string;
  details?: Record<string, unknown>;
  data: T;
}

interface LoginData {
  token: string;
  user: { username: string };
  role: unknown;
}

/**
 * Requires a reachable Postgres with migrations applied and `npm run db:seed`
 * already run (spec section 17) - this suite exercises the real database, not
 * mocked repositories. Uses the demo accounts created by
 * `src/database/seeds/user.seed.ts`.
 */
describe('Backend API (e2e)', () => {
  let app: INestApplication<App>;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'admin123';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        errorHttpStatusCode:
          HttpStatus.UNPROCESSABLE_ENTITY as unknown as ErrorHttpStatusCode,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function loginAs(username: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username, password })
      .expect(HttpStatus.OK);

    const body = res.body as Envelope<LoginData>;
    return body.data.token;
  }

  it('logs in with valid demo credentials and returns the section-9.2 envelope', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'admin', password: adminPassword })
      .expect(HttpStatus.OK);

    const body = res.body as Envelope<LoginData>;
    expect(body).toMatchObject({
      success: true,
      data: { token: expect.any(String) },
    });
    expect(body.data.user).toMatchObject({ username: 'admin' });
    expect(body.data.role).toBeDefined();
  });

  it('rejects a bad password with 401 INVALID_CREDENTIALS', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'definitely-wrong' })
      .expect(HttpStatus.UNAUTHORIZED);

    expect(res.body).toMatchObject({
      success: false,
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('rejects a request with no token with 401', async () => {
    await request(app.getHttpServer())
      .get('/api/users')
      .expect(HttpStatus.UNAUTHORIZED);
  });

  it('rejects an authenticated manager from GET /users with 403', async () => {
    const token = await loginAs('manager', 'manager123');

    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(HttpStatus.FORBIDDEN);
  });

  it('returns a paginated list for an authenticated super_admin', async () => {
    const token = await loginAs('admin', adminPassword);

    const res = await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(HttpStatus.OK);

    expect(res.body).toMatchObject({
      success: true,
      data: { items: expect.any(Array), page: 1, total: expect.any(Number) },
    });
  });

  it('returns 422 with field details on a validation failure', async () => {
    const token = await loginAs('admin', adminPassword);

    const res = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'a' }) // missing required fields
      .expect(HttpStatus.UNPROCESSABLE_ENTITY);

    expect(res.body).toMatchObject({
      success: false,
      details: expect.any(Object),
    });
  });

  it('creates then deletes a user, and the delete returns 200 with data: null (never 204)', async () => {
    const token = await loginAs('admin', adminPassword);

    const created = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'E2E Temp User',
        username: `e2e-temp-${Date.now()}`,
        email: `e2e-temp-${Date.now()}@example.com`,
        roles: ['viewer'],
        status: 'active',
      })
      .expect(HttpStatus.CREATED);

    const createdBody = created.body as Envelope<{ id: string }>;
    const userId = createdBody.data.id;

    const deleted = await request(app.getHttpServer())
      .delete(`/api/users/${userId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(HttpStatus.OK);

    expect(deleted.body).toEqual({ success: true, data: null });
  });

  it('frees a soft-deleted account username and email for reuse', async () => {
    const token = await loginAs('admin', adminPassword);
    const stamp = Date.now();
    const identity = {
      displayName: 'E2E Recycled Identity',
      username: `e2e-recycled-${stamp}`,
      email: `e2e-recycled-${stamp}@example.com`,
      roles: ['viewer'],
      status: 'active',
    };

    const first = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send(identity)
      .expect(HttpStatus.CREATED);

    const firstBody = first.body as Envelope<{ id: string }>;

    await request(app.getHttpServer())
      .delete(`/api/users/${firstBody.data.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(HttpStatus.OK);

    // The row is still on disk (soft delete keeps the audit trail), so this
    // only works because the unique indexes are scoped to `deleted_at IS NULL`.
    const second = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send(identity)
      .expect(HttpStatus.CREATED);

    const secondBody = second.body as Envelope<{ id: string }>;
    expect(secondBody.data.id).not.toBe(firstBody.data.id);
  });

  it('still rejects a duplicate email among live accounts with 409 EMAIL_TAKEN', async () => {
    const token = await loginAs('admin', adminPassword);
    const stamp = Date.now();
    const email = `e2e-duplicate-${stamp}@example.com`;

    await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'E2E Duplicate Source',
        username: `e2e-duplicate-a-${stamp}`,
        email,
        roles: ['viewer'],
        status: 'active',
      })
      .expect(HttpStatus.CREATED);

    const conflict = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'E2E Duplicate Attempt',
        username: `e2e-duplicate-b-${stamp}`,
        email,
        roles: ['viewer'],
        status: 'active',
      })
      .expect(HttpStatus.CONFLICT);

    expect(conflict.body).toMatchObject({
      success: false,
      code: 'EMAIL_TAKEN',
    });
  });
});
