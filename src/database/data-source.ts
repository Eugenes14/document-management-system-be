import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { buildDatabaseConfig } from '../config/database.config';
import { SnakeNamingStrategy } from './snake-naming.strategy';

dotenv.config();

const db = buildDatabaseConfig();

/**
 * The plain `DataSource` the TypeORM CLI points at (`npm run typeorm`,
 * `migration:generate`, `migration:run`). It cannot resolve Nest's DI
 * container, so it loads `.env` itself and uses glob paths instead of
 * `autoLoadEntities`. Shares `buildDatabaseConfig()` with `database.module.ts`
 * so the two can never diverge (§12.3).
 */
export const dataSourceOptions: DataSourceOptions = {
  type: db.type,
  host: db.host,
  port: db.port,
  username: db.username,
  password: db.password,
  database: db.database,
  schema: db.schema,
  ssl: db.ssl ? { rejectUnauthorized: false } : false,
  logging: db.logging,
  synchronize: false,
  namingStrategy: new SnakeNamingStrategy(),
  entities: ['src/**/*.entity.ts'],
  migrations: ['src/database/migrations/*.ts'],
} as DataSourceOptions;

export default new DataSource(dataSourceOptions);
