import { registerAs } from '@nestjs/config';
import type { DataSourceOptions } from 'typeorm';

export interface DatabaseConfig {
  type: DataSourceOptions['type'];
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  schema?: string;
  ssl: boolean;
  logging: boolean;
}

/**
 * One factory read by both `database.module.ts` (Nest) and `data-source.ts`
 * (TypeORM CLI), so switching `DB_TYPE` and the two DataSources can never
 * drift apart (§12.1, §12.3).
 */
export function buildDatabaseConfig(): DatabaseConfig {
  return {
    type: (process.env.DB_TYPE as DataSourceOptions['type']) ?? 'postgres',
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    username: process.env.DB_USERNAME ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'postgres',
    database: process.env.DB_DATABASE ?? 'app',
    schema: process.env.DB_SCHEMA,
    ssl: process.env.DB_SSL === 'true',
    logging: process.env.DB_LOGGING === 'true',
  };
}

export default registerAs('database', buildDatabaseConfig);
