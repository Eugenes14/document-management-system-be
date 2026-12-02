#!/usr/bin/env node
/**
 * Development convenience: drop schema, re-run all migrations, reseed.
 * Refuses to run in production (§12.4) — this is destructive.
 */
const { execSync } = require('node:child_process');

if (process.env.NODE_ENV === 'production') {
  console.error('db:reset refuses to run when NODE_ENV=production.');
  process.exit(1);
}

const steps = ['npm run schema:drop', 'npm run migration:run', 'npm run db:seed'];

for (const step of steps) {
  console.log(`\n> ${step}`);
  execSync(step, { stdio: 'inherit' });
}
