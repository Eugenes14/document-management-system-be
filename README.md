# Backend API Boilerplate

Reusable NestJS backend: JWT auth, role + permission RBAC, TypeORM
migrations, and file upload — built as the drop-in API for the companion
`frontend/` dashboard. Full behavioural spec: [`backend-requirement.md`](../backend-requirement.md).

## Stack

NestJS 12 · TypeORM 1.x (PostgreSQL by default) · Passport JWT · class-validator ·
`http-status-codes` · Swagger · Jest/Supertest.

## First run

```bash
npm install
cp .env.example .env
# edit .env: at minimum set a real JWT_SECRET / JWT_REFRESH_SECRET and your
# Postgres credentials (DB_HOST/DB_USERNAME/DB_PASSWORD/DB_DATABASE)

npm run migration:generate InitialSchema   # diffs the entities already in src/modules/*/entities against your empty database
npm run migration:run
npm run db:seed                            # creates admin / manager / viewer demo users

npm run start:dev
```

The migrations folder ships empty on purpose — see [§12.4 of the spec](../backend-requirement.md#124-commands--the-headline-requirement):
the first migration is generated from the entities already in this repo,
exactly like every migration after it.

Swagger UI: `http://localhost:4000/api/docs` (non-production only).
Health check: `GET /api/health`.

## Connecting the frontend

Point the frontend's `.env.local` at this API and turn off its dummy data layer:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
NEXT_PUBLIC_USE_MOCK_SERVICES=false
```

No frontend code changes should be required — the response envelope, auth
envelope, and every endpoint in `backend-requirement.md` §9 are a binding
contract against that codebase.

## Scripts

| Script | What it does |
|---|---|
| `start:dev` | Watch mode |
| `build` / `start:prod` | Compile to `dist/`, then run it |
| `lint` | ESLint (`--fix`) |
| `test` / `test:watch` / `test:cov` | Unit tests (`*.spec.ts`, colocated with source) |
| `test:e2e` | Supertest suite in `test/` — needs a reachable, migrated, seeded database |
| `migration:generate <Name>` | Diffs entities vs. the database, writes `src/database/migrations/<timestamp>-<Name>.ts` |
| `migration:create <Name>` | Empty migration file, for hand-written changes (data backfills, etc.) |
| `migration:run` / `migration:revert` / `migration:show` | Apply / roll back / list migrations |
| `db:seed` | Idempotent: permissions, roles, demo users |
| `db:reset` | `schema:drop` → `migration:run` → `db:seed`. Refuses to run when `NODE_ENV=production` |

## Architecture

```
src/
├── common/       # guards, filters, interceptors, decorators, middleware — framework-level, never imports modules/
├── config/       # the only place process.env is read; everything else gets typed config via ConfigService
├── database/     # data-source.ts (CLI), database.module.ts (Nest), migrations/, seeds/
└── modules/      # one folder per domain: auth, users, roles, permissions, profile, dashboard, uploads, health
```

Controllers are thin (route + guards + DTO + delegate). Services own
transactions and domain rules and throw `AppException(message, status, code)`
for anything the frontend needs a machine-readable `code` for — the global
`AllExceptionsFilter` turns every exception into the one error envelope.

### Response envelope

Every 2xx is `{ success: true, data }`. Enforced once by `TransformInterceptor`
— controllers return plain payloads or `null`, never raw objects that could
collide with the envelope shape. `DELETE`/logout/password-change return `200`
with `data: null`, never `204`. See spec §8 for the full contract and the
reasoning (the frontend's Axios layer unwraps exactly one `data` level).

### RBAC

Three global guards run in order: `JwtAuthGuard` (skipped by `@Public()`) →
`RolesGuard` (`@Roles(...)`, any-of) → `PermissionsGuard`
(`@RequirePermissions(...)` all-of, or `@AnyPermission(...)` any-of). The
schema is always many-to-many; `AUTH_MULTI_ROLE` only changes whether the
login envelope's `role` is a single object or an array, and whether
`UsersService` rejects a second role. See spec §10.

### Adding a module

1. `src/modules/<name>/entities/<name>.entity.ts`
2. `npm run migration:generate Add<Name>Table` → **read the generated SQL** → `npm run migration:run`
3. Add permission keys to `common/constants/permission.constants.ts`, seed them in `database/seeds/permission.seed.ts`
4. DTOs, a thin controller decorated with `@Roles`/`@RequirePermissions`, a service with the domain logic
5. Register the module in `app.module.ts`

Nothing in `common/`, `config/`, or `database/` should need to change for a
new domain module — if it does, that usually means the abstraction is
missing something, not that this module is special.

### Soft delete and unique columns

`User` is the only soft-deleted entity (`deletedAt`), so its audit trail
survives a deletion. That collides with uniqueness: a plain unique index keeps
a deleted account's `username` and `email` reserved forever, and because
`findOne` hides soft-deleted rows, the service's own check passes and the
INSERT then fails on a constraint the API never saw.

The fix is a partial unique index — uniqueness scoped to live rows only:

```ts
@Index('UQ_users_username_active', { unique: true, where: 'deleted_at IS NULL' })
```

So deleting an account releases its identifiers, while two *live* accounts
still cannot share one (`409 EMAIL_TAKEN` / `USERNAME_TAKEN` from the service,
and the database refuses it regardless).

Two things to know before copying this pattern:

- **`migration:generate` cannot see this change on an existing index.**
  TypeORM's schema diff compares an index's columns, uniqueness, type and
  spatial/fulltext flags — never its `where` predicate. Switching a plain
  unique index to a partial one reports "no changes". That is why
  `1788699220519-AddPartialUniqueUserIndexes.ts` is hand-written; adding a
  partial index to a column that has none is detected normally.
- **MySQL/MariaDB have no partial indexes** and silently ignore the `where`,
  producing a full unique index and reinstating the original problem. There,
  either drop the DB-level unique index and rely on the service checks (weaker
  — it loses the guarantee under concurrency), or clear the identifiers on
  delete (e.g. `email = 'deleted+' || id || '@invalid'`) so the live value is
  freed. PostgreSQL, SQLite and SQL Server all support partial indexes.

As a backstop, `AllExceptionsFilter` maps any driver-level unique violation
(Postgres `23505`, MySQL `1062`, etc.) to `409 DUPLICATE_VALUE`, so a race
between the service check and the INSERT still returns the documented error
envelope instead of a 500 carrying the driver's constraint text.

## Known environment quirks worth knowing about

- **`strict` is on, `strictPropertyInitialization` is deliberately off.**
  Entities are hydrated by TypeORM and DTOs by the `ValidationPipe`, so no
  constructor ever assigns those fields and the check reports ~65 false
  positives (`TS2564: Property 'username' has no initializer`). The only way
  to satisfy it is a `!` on every entity/DTO property, asserting something the
  compiler still cannot verify. Every other strict check stays on.
- **`http-status-codes` naming.** Import `HttpStatus` from
  `src/common/constants/http-status.constants.ts` everywhere — it is a
  re-export of `StatusCodes`. Numeric literals for HTTP status are not used
  anywhere in this codebase.
- **`@nestjs/throttler@6.5.0`'s published peer range caps at Nest 11**, one
  release behind this boilerplate's Nest 12. The package itself works fine on
  Nest 12; only its `package.json` peer metadata is stale. `package.json`
  carries an `overrides` entry that resolves this without `--legacy-peer-deps`.
  Safe to drop once upstream ships a Nest-12 peer range.
- **Jest needs `--experimental-vm-modules`.** NestJS 12's packages ship as
  pure ESM (`"type": "module"`, no CJS build). Node itself already handles
  `require()` of these packages transparently, but Jest's own sandboxed
  module loader needs the V8 flag to do the same — already wired into every
  `test*` script via `cross-env`, so `npm test` just works. No action needed
  unless you're invoking `jest` directly, in which case set
  `NODE_OPTIONS=--experimental-vm-modules` yourself.
- **`argon2` has a native build step.** `npm install` may report it under
  `npm warn allow-scripts`; approve it once with
  `npm approve-scripts argon2` (it hashes into `package.json#allowScripts`,
  a one-time step for anyone who clones fresh with a strict npm config).
- **TypeORM 1.x removed `loadRelationCountAndMap`.** `RolesService` uses
  `loadRelationIdAndMap` instead and derives the count client-side — fine at
  boilerplate scale; swap for a `COUNT` subquery if a deployment's role list
  grows very large.
- **UUID primary keys need Postgres ≥ 13**, or the `pgcrypto`/`uuid-ossp`
  extension enabled on an older instance, since `gen_random_uuid()` is what
  TypeORM's Postgres driver emits for `@PrimaryGeneratedColumn('uuid')`.

## What's deliberately not wired up

- **`POST /auth/refresh`** exists and rotates an httpOnly refresh cookie on
  login, but the current frontend only ever reads `token` from the login body
  — adopting the refresh flow is a coordinated frontend change, not something
  this API can force. See spec §10.1.
- **S3 upload storage** (`UPLOAD_DRIVER=s3`) is implemented and installed
  (`@aws-sdk/client-s3`), but requires `S3_BUCKET`/`S3_PUBLIC_BASE_URL` to be
  configured — the default remains local disk storage under `UPLOAD_DIR`.
