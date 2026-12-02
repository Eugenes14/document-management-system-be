import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `schema` only exists on the dialect-specific option types, and the union
 * TypeORM exposes here does not carry it. Mirrors the helper in
 * `AddDocumentManagement1789200000000`.
 */
function schemaOf(queryRunner: QueryRunner): string {
  return (
    (queryRunner.connection.options as { schema?: string }).schema ?? 'default'
  );
}

/**
 * TypeORM keeps bookkeeping for views and `STORED` generated columns in a
 * `typeorm_metadata` table that it normally creates for itself the first time
 * it needs one. `document_versions.search_vector` (added by
 * `AddDocumentManagement1789200000000`) was created with raw SQL instead, so
 * that table was never created â€” and the CLI's schema reader unconditionally
 * queries it once it sees any `GENERATED ALWAYS ... STORED` column, with no
 * existence check. Every `migration:generate`/`migration:run` against this
 * schema failed with `relation "default.typeorm_metadata" does not exist`
 * until this table exists, so it is created here (matching TypeORM's own
 * `createTypeormMetadataTable` shape) with the one row `search_vector`
 * requires.
 */
export class CreateTypeormMetadataTable1789200100000 implements MigrationInterface {
  name = 'CreateTypeormMetadataTable1789200100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schemaName = schemaOf(queryRunner);
    const schema = `"${schemaName}"`;

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${schema}.typeorm_metadata (
        type varchar NOT NULL,
        database varchar NULL,
        schema varchar NULL,
        "table" varchar NULL,
        name varchar NULL,
        value text NULL
      )
    `);

    await queryRunner.query(
      `
      INSERT INTO ${schema}.typeorm_metadata (type, schema, "table", name, value)
      VALUES ('GENERATED_COLUMN', $1, 'document_versions', 'search_vector', $2)
      `,
      [
        schemaName,
        `to_tsvector('simple'::regconfig, "left"(COALESCE(extracted_text, ''::text), 500000))`,
      ],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;
    await queryRunner.query(`DROP TABLE ${schema}.typeorm_metadata`);
  }
}

