import { MigrationInterface, QueryRunner } from 'typeorm';

function schemaOf(queryRunner: QueryRunner): string {
  return (
    (queryRunner.connection.options as { schema?: string }).schema ?? 'default'
  );
}

/**
 * Must stay identical to `SEARCH_VECTOR_EXPRESSION` on the entity. Copied, not
 * imported, so this migration keeps meaning the same thing if the entity
 * changes later.
 */
const SEARCH_VECTOR_EXPRESSION = `to_tsvector('simple'::regconfig, "left"(COALESCE(extracted_text, ''::text), 500000))`;

/** TypeORM's own foreign key names, so entities and schema agree. */
const FK_DIVISIONS_DIRECTORATE = 'FK_703b9db0f310547f7d9b333a4d3';
const FK_DOCUMENTS_DELETED_BY = 'FK_6e8f92451e0d2143f04daa161f7';

/**
 * Puts back what `AlterDocumentTypeTable1789436791774` removed.
 *
 * That migration was generated while the entities did not yet declare the
 * search column, CHECK constraints or special indexes, so TypeORM treated all
 * of them as stray and dropped them. Losing `search_vector` broke every
 * content search with a 500. The entities now declare everything below, so a
 * future `migration:generate` leaves it alone.
 *
 * Restoring the generated column recomputes it from `extracted_text`, so text
 * extracted before the drop becomes searchable again without re-running OCR.
 */
export class RestoreDocumentSearchSchema1789500000000 implements MigrationInterface {
  name = 'RestoreDocumentSearchSchema1789500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schemaName = schemaOf(queryRunner);
    const schema = `"${schemaName}"`;

    await queryRunner.query(`
      ALTER TABLE ${schema}.document_versions
        ADD COLUMN IF NOT EXISTS search_vector tsvector
        GENERATED ALWAYS AS (${SEARCH_VECTOR_EXPRESSION}) STORED
    `);

    // TypeORM looks the expression up by database name. The earlier row was
    // written with database NULL, never matched, and is what let generate
    // treat the column as unknown in the first place.
    await queryRunner.query(
      `DELETE FROM ${schema}.typeorm_metadata
       WHERE type = 'GENERATED_COLUMN' AND "table" = 'document_versions' AND name = 'search_vector'`,
    );
    await queryRunner.query(
      `INSERT INTO ${schema}.typeorm_metadata (type, database, schema, "table", name, value)
       VALUES ('GENERATED_COLUMN', current_database(), $1, 'document_versions', 'search_vector', $2)`,
      [schemaName, SEARCH_VECTOR_EXPRESSION],
    );

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_document_versions_search_vector"
        ON ${schema}.document_versions USING gin (search_vector)
    `);

    const [trgm] = (await queryRunner.query(`
      SELECT n.nspname AS schema
      FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
      WHERE e.extname = 'pg_trgm'
    `)) as { schema: string }[];
    const trgmOps = `"${trgm.schema}".gin_trgm_ops`;

    for (const column of ['nama', 'penerbit', 'nomor']) {
      await queryRunner.query(`
        CREATE INDEX IF NOT EXISTS "IDX_documents_${column}_trgm"
          ON ${schema}.documents USING gin (${column} ${trgmOps})
      `);
    }

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_directorates_code_active"
        ON ${schema}.directorates USING btree (code) WHERE deleted_at IS NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_divisions_code_active"
        ON ${schema}.divisions USING btree (code) WHERE deleted_at IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE ${schema}.documents
        ADD CONSTRAINT "CHK_documents_category"
          CHECK (category IN ('BIS', 'DIREKTORAT', 'DIVISI')),
        ADD CONSTRAINT "CHK_documents_owner_unit" CHECK (
          (category = 'DIREKTORAT' AND directorate_id IS NOT NULL AND division_id IS NULL)
          OR (category = 'DIVISI' AND division_id IS NOT NULL AND directorate_id IS NULL)
          OR (category = 'BIS' AND NOT (directorate_id IS NOT NULL AND division_id IS NOT NULL))
        ),
        ADD CONSTRAINT "CHK_documents_date_range"
          CHECK (tanggal_berakhir IS NULL OR tanggal_berakhir >= tanggal_mulai),
        ADD CONSTRAINT "CHK_documents_status_mode" CHECK (
          (status_mode = 'auto' AND status_manual IS NULL)
          OR (status_mode = 'manual' AND status_manual IN ('AKTIF', 'BERAKHIR'))
        ),
        ADD CONSTRAINT "${FK_DOCUMENTS_DELETED_BY}"
          FOREIGN KEY (deleted_by) REFERENCES ${schema}.users(id) ON DELETE SET NULL
    `);
    await queryRunner.query(`
      ALTER TABLE ${schema}.document_versions
        ADD CONSTRAINT "CHK_document_versions_extraction_status" CHECK (
          extraction_status IN ('PENDING', 'PROCESSING', 'DONE', 'FAILED', 'NOT_APPLICABLE')
        )
    `);
    await queryRunner.query(`
      ALTER TABLE ${schema}.activity_logs
        ADD CONSTRAINT "CHK_activity_logs_result"
          CHECK (result IN ('SUCCESS', 'DENIED', 'FAILED'))
    `);

    // `directorate_id` is NOT NULL; SET NULL could only ever fail (spec §2.4).
    await queryRunner.query(
      `ALTER TABLE ${schema}.divisions DROP CONSTRAINT IF EXISTS "${FK_DIVISIONS_DIRECTORATE}"`,
    );
    await queryRunner.query(`
      ALTER TABLE ${schema}.divisions
        ADD CONSTRAINT "${FK_DIVISIONS_DIRECTORATE}"
        FOREIGN KEY (directorate_id) REFERENCES ${schema}.directorates(id) ON DELETE RESTRICT
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    await queryRunner.query(
      `ALTER TABLE ${schema}.divisions DROP CONSTRAINT IF EXISTS "${FK_DIVISIONS_DIRECTORATE}"`,
    );
    await queryRunner.query(`
      ALTER TABLE ${schema}.divisions
        ADD CONSTRAINT "${FK_DIVISIONS_DIRECTORATE}"
        FOREIGN KEY (directorate_id) REFERENCES ${schema}.directorates(id) ON DELETE SET NULL
    `);

    await queryRunner.query(
      `ALTER TABLE ${schema}.activity_logs DROP CONSTRAINT IF EXISTS "CHK_activity_logs_result"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.document_versions DROP CONSTRAINT IF EXISTS "CHK_document_versions_extraction_status"`,
    );
    await queryRunner.query(`
      ALTER TABLE ${schema}.documents
        DROP CONSTRAINT IF EXISTS "${FK_DOCUMENTS_DELETED_BY}",
        DROP CONSTRAINT IF EXISTS "CHK_documents_status_mode",
        DROP CONSTRAINT IF EXISTS "CHK_documents_date_range",
        DROP CONSTRAINT IF EXISTS "CHK_documents_owner_unit",
        DROP CONSTRAINT IF EXISTS "CHK_documents_category"
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."UQ_divisions_code_active"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."UQ_directorates_code_active"`,
    );
    for (const column of ['nama', 'penerbit', 'nomor']) {
      await queryRunner.query(
        `DROP INDEX IF EXISTS ${schema}."IDX_documents_${column}_trgm"`,
      );
    }
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_document_versions_search_vector"`,
    );
    await queryRunner.query(
      `DELETE FROM ${schema}.typeorm_metadata
       WHERE type = 'GENERATED_COLUMN' AND "table" = 'document_versions' AND name = 'search_vector'`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.document_versions DROP COLUMN IF EXISTS search_vector`,
    );
  }
}
