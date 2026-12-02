import { MigrationInterface, QueryRunner } from 'typeorm';

function schemaOf(queryRunner: QueryRunner): string {
  return (
    (queryRunner.connection.options as { schema?: string }).schema ?? 'default'
  );
}

/**
 * Document module extensions:
 *  - `counter_parties` master data, replacing the free-text
 *    `documents.penerbit`. Existing values are backfilled: one counter party
 *    per distinct (trimmed) publisher, coded `CP-0001`, `CP-0002`, ... and
 *    every document re-pointed at its row before the column is dropped.
 *  - `branches` master data and the BRANCH document category.
 *  - `documents.deskripsi`.
 *  - `document_versions.replaced_at/replaced_by` for in-place file replace.
 *  - `document_version_attachments`.
 *
 * Constraint names follow TypeORM's own scheme so `migration:generate` sees
 * no drift afterwards.
 */
export class AddCounterPartyBranchAttachment1790300000000 implements MigrationInterface {
  name = 'AddCounterPartyBranchAttachment1790300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schemaName = schemaOf(queryRunner);
    const schema = `"${schemaName}"`;

    // --- master data -------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE ${schema}."counter_parties" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "code" character varying NOT NULL, "name" character varying NOT NULL, "description" character varying, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_ae28c24571757d385b3dc52d778" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_counter_parties_code_active" ON ${schema}."counter_parties" ("code") WHERE deleted_at IS NULL`,
    );

    await queryRunner.query(
      `CREATE TABLE ${schema}."branches" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "code" character varying NOT NULL, "name" character varying NOT NULL, "address" character varying, "description" character varying, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_7f37d3b42defea97f1df0d19535" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_branches_code_active" ON ${schema}."branches" ("code") WHERE deleted_at IS NULL`,
    );

    // --- penerbit -> counter_party_id ---------------------------------------
    // Soft-deleted documents are included: the column becomes NOT NULL for
    // every row. A blank publisher (should not exist, but is not prevented at
    // the database level) maps to a "-" counter party.
    await queryRunner.query(
      `INSERT INTO ${schema}."counter_parties" ("code", "name")
       SELECT 'CP-' || lpad((row_number() OVER (ORDER BY src.name))::text, 4, '0'), src.name
       FROM (
         SELECT DISTINCT coalesce(nullif(trim(penerbit), ''), '-') AS name
         FROM ${schema}."documents"
       ) src`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD "counter_party_id" uuid`,
    );
    await queryRunner.query(
      `UPDATE ${schema}."documents" d
       SET counter_party_id = cp.id
       FROM ${schema}."counter_parties" cp
       WHERE cp.name = coalesce(nullif(trim(d.penerbit), ''), '-')`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ALTER COLUMN "counter_party_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_documents_penerbit_trgm"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP COLUMN "penerbit"`,
    );

    const trgmOps = await this.trgmOps(queryRunner);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_counter_parties_name_trgm" ON ${schema}."counter_parties" USING gin (name ${trgmOps})`,
    );

    // --- branch, deskripsi ----------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD "branch_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD "deskripsi" text`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_branch_id" ON ${schema}."documents" ("branch_id") WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_counter_party_id" ON ${schema}."documents" ("counter_party_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "FK_5ea0962bd9522ec84da2d441b26" FOREIGN KEY ("counter_party_id") REFERENCES ${schema}."counter_parties"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "FK_c50cbf5da61f5c0df579dd7ac5a" FOREIGN KEY ("branch_id") REFERENCES ${schema}."branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_category"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_category" CHECK (category IN ('BIS', 'DIREKTORAT', 'DIVISI', 'BRANCH'))`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_owner_unit"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_owner_unit" CHECK ((category = 'DIREKTORAT' AND directorate_id IS NOT NULL AND division_id IS NULL AND branch_id IS NULL)
   OR (category = 'DIVISI' AND division_id IS NOT NULL AND directorate_id IS NULL AND branch_id IS NULL)
   OR (category = 'BRANCH' AND branch_id IS NOT NULL AND directorate_id IS NULL AND division_id IS NULL)
   OR (category = 'BIS' AND branch_id IS NULL AND NOT (directorate_id IS NOT NULL AND division_id IS NOT NULL)))`,
    );

    // --- version replace ------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_versions" ADD "replaced_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_versions" ADD "replaced_by" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_versions" ADD CONSTRAINT "FK_efe0ea3ac3cd581927d4bc54883" FOREIGN KEY ("replaced_by") REFERENCES ${schema}."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    // --- attachments ----------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE ${schema}."document_version_attachments" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "document_id" uuid NOT NULL, "version_id" uuid NOT NULL, "storage_key" character varying(500) NOT NULL, "original_name" character varying(500) NOT NULL, "extension" character varying(20), "mime_type" character varying(255) NOT NULL, "size" bigint NOT NULL, "checksum_sha256" character(64) NOT NULL, "uploaded_by" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b17542bd963c482b3eee045087b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_document_version_attachments_version_id" ON ${schema}."document_version_attachments" ("version_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_document_version_attachments_document_id" ON ${schema}."document_version_attachments" ("document_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_document_version_attachments_storage_key" ON ${schema}."document_version_attachments" ("storage_key")`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_version_attachments" ADD CONSTRAINT "FK_248cb15961ca0c9393e6c718de1" FOREIGN KEY ("document_id") REFERENCES ${schema}."documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_version_attachments" ADD CONSTRAINT "FK_35ad87781ba80b030b939cc5f1e" FOREIGN KEY ("version_id") REFERENCES ${schema}."document_versions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_version_attachments" ADD CONSTRAINT "FK_74d206474d4b6954c083f568cc4" FOREIGN KEY ("uploaded_by") REFERENCES ${schema}."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    // Attachment files on disk are left in place; only the rows go.
    await queryRunner.query(
      `DROP TABLE IF EXISTS ${schema}."document_version_attachments"`,
    );

    await queryRunner.query(
      `ALTER TABLE ${schema}."document_versions" DROP CONSTRAINT "FK_efe0ea3ac3cd581927d4bc54883"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_versions" DROP COLUMN "replaced_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_versions" DROP COLUMN "replaced_at"`,
    );

    // BRANCH documents cannot be represented in the old shape; the down path
    // refuses rather than silently re-categorising them.
    const [{ count }] = (await queryRunner.query(
      `SELECT count(*)::int AS count FROM ${schema}."documents" WHERE category = 'BRANCH'`,
    )) as { count: number }[];
    if (count > 0) {
      throw new Error(
        `Cannot revert: ${count} BRANCH document(s) exist. Re-categorise or remove them first.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_owner_unit"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_owner_unit" CHECK ((category = 'DIREKTORAT' AND directorate_id IS NOT NULL AND division_id IS NULL)
   OR (category = 'DIVISI' AND division_id IS NOT NULL AND directorate_id IS NULL)
   OR (category = 'BIS' AND NOT (directorate_id IS NOT NULL AND division_id IS NOT NULL)))`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_category"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_category" CHECK (category IN ('BIS', 'DIREKTORAT', 'DIVISI'))`,
    );

    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "FK_c50cbf5da61f5c0df579dd7ac5a"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "FK_5ea0962bd9522ec84da2d441b26"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_documents_counter_party_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_documents_branch_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP COLUMN "deskripsi"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP COLUMN "branch_id"`,
    );

    // Restore penerbit from the counter party name.
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD "penerbit" character varying(255)`,
    );
    await queryRunner.query(
      `UPDATE ${schema}."documents" d
       SET penerbit = left(cp.name, 255)
       FROM ${schema}."counter_parties" cp
       WHERE cp.id = d.counter_party_id`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ALTER COLUMN "penerbit" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP COLUMN "counter_party_id"`,
    );

    const trgmOps = await this.trgmOps(queryRunner);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_documents_penerbit_trgm" ON ${schema}."documents" USING gin (penerbit ${trgmOps})`,
    );

    await queryRunner.query(`DROP TABLE IF EXISTS ${schema}."branches"`);
    await queryRunner.query(`DROP TABLE IF EXISTS ${schema}."counter_parties"`);
  }

  /** `gin_trgm_ops` qualified by whichever schema the extension lives in. */
  private async trgmOps(queryRunner: QueryRunner): Promise<string> {
    const [trgm] = (await queryRunner.query(`
      SELECT n.nspname AS schema
      FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
      WHERE e.extname = 'pg_trgm'
    `)) as { schema: string }[];

    return `"${trgm.schema}".gin_trgm_ops`;
  }
}
