import 'reflect-metadata';
import * as dotenv from 'dotenv';
import dataSource from '../data-source';
import { seedDocumentPermissions } from './document-permission.seed';
import { seedPermissions } from './permission.seed';
import { seedRoles } from './role.seed';
import { seedUsers } from './user.seed';

dotenv.config();

async function run(): Promise<void> {
  await dataSource.initialize();

  try {
    const permissions = await seedPermissions(dataSource);
    const roles = await seedRoles(dataSource, permissions);
    await seedUsers(dataSource, roles);
    await seedDocumentPermissions(dataSource);
    console.log('[seed] Done.');
  } finally {
    await dataSource.destroy();
  }
}

run().catch((error: unknown) => {
  console.error('[seed] Failed:', error);
  process.exit(1);
});
