#!/usr/bin/env node
/**
 * Ergonomics wrapper around the TypeORM CLI (§12.4). The raw CLI requires a
 * full output path under `src/database/migrations/`, which is tedious and
 * easy to typo — this takes a plain name instead:
 *
 *   bun migration:generate AddOrdersTable
 *   bun migration:create AddOrdersTable
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const mode = process.argv[2]; // "generate" | "create"
const rawName = process.argv[3];

if (mode !== 'generate' && mode !== 'create') {
  console.error('Usage: node scripts/migration.js <generate|create> [Name]');
  process.exit(1);
}

const name = rawName && /^[A-Za-z][A-Za-z0-9]*$/.test(rawName)
  ? rawName
  : `Migration${Date.now()}`;

if (rawName && name !== rawName) {
  console.error('Migration name must be alphanumeric and start with a letter, e.g. AddOrdersTable.');
  process.exit(1);
}

const outputPath = `src/database/migrations/${name}`;

// Invoke the locally installed binary directly (via PATH) rather than through
// npx, which fails to resolve the .exe/.bunx shims that `bun install`
// produces in node_modules/.bin on Windows.
const binDir = path.resolve(process.cwd(), 'node_modules', '.bin');

const result = spawnSync(
  'typeorm-ts-node-commonjs',
  ['-d', 'src/database/data-source.ts', `migration:${mode}`, outputPath],
  {
    stdio: 'pipe',
    shell: true,
    encoding: 'utf-8',
    env: { ...process.env, PATH: `${binDir}${path.delimiter}${process.env.PATH}` },
  },
);

const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
process.stdout.write(output);

if (mode === 'generate' && /No changes in database schema were found/i.test(output)) {
  console.error(
    `\nNo changes found. Did you save the entity file? Is the database reachable and up to date with the last migration?`,
  );
}

process.exit(result.status ?? 1);
