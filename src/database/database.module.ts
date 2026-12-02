import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import type { DatabaseConfig } from '../config/database.config';
import { SnakeNamingStrategy } from './snake-naming.strategy';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): TypeOrmModuleOptions => {
        const db = configService.getOrThrow<DatabaseConfig>('database');

        // Built dynamically from `DB_TYPE` (spec section 12.1), which defeats
        // TypeORM's per-dialect discriminated union - the cast is intentional.
        return {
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
          autoLoadEntities: true,
        } as TypeOrmModuleOptions;
      },
    }),
  ],
})
export class DatabaseModule {}
