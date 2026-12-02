import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `schema` only exists on the dialect-specific option types, and the union
 * TypeORM exposes here does not carry it. This deployment is PostgreSQL with
 * `DB_SCHEMA=default` - a reserved word, hence the quoting at every call site.
 */
function schemaOf(queryRunner: QueryRunner): string {
  return (
    (queryRunner.connection.options as { schema?: string }).schema ?? 'default'
  );
}

/**
 * The whole document module's schema, in the order spec section 6 requires: the
 * trigram extension, the user/unit link the visibility rule depends on, two
 * pre-existing schema bugs, then the three new tables and the audit columns.
 *
 * Written by hand rather than generated. The generator cannot express partial
 * indexes with expressions, a generated tsvector column, or the CHECK
 * constraints that make an invalid category/unit combination impossible — and
 * those are the parts that carry the rules.
 */
export class AddDocumentManagement1789200000000 implements MigrationInterface {
  name = 'AddDocumentManagement1789200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    // 6.6 — trigram support for the metadata ILIKE searches. This database has
    // no `public` schema, so the extension goes into the application schema.
    // If pg_trgm was already installed elsewhere, IF NOT EXISTS keeps it
    // there — hence the operator class schema is read back, not assumed.
    await queryRunner.query(
      `CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA ${schema}`,
    );
    const [trgm] = (await queryRunner.query(`
      SELECT n.nspname AS schema
      FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
      WHERE e.extname = 'pg_trgm'
    `)) as { schema: string }[];
    const trgmOps = `"${trgm.schema}".gin_trgm_ops`;

    // 6.1 — without these two columns the system cannot tell which directorate
    // a director belongs to, and the entire visibility rule has nothing to
    // stand on.
    await queryRunner.query(`
      ALTER TABLE ${schema}.users
        ADD COLUMN IF NOT EXISTS directorate_id uuid NULL,
        ADD COLUMN IF NOT EXISTS division_id uuid NULL
    `);
    await queryRunner.query(`
      ALTER TABLE ${schema}.users
        ADD CONSTRAINT "FK_users_directorate_id"
        FOREIGN KEY (directorate_id) REFERENCES ${schema}.directorates(id) ON DELETE SET NULL
    `);
    await queryRunner.query(`
      ALTER TABLE ${schema}.users
        ADD CONSTRAINT "FK_users_division_id"
        FOREIGN KEY (division_id) REFERENCES ${schema}.divisions(id) ON DELETE SET NULL
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_users_directorate_id" ON ${schema}.users USING btree (directorate_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_users_division_id" ON ${schema}.users USING btree (division_id)`,
    );

    // 2.4/6.7 — `divisions.directorate_id` is NOT NULL but its foreign key
    // said ON DELETE SET NULL. Deleting a directorate could only ever fail
    // with a not-null violation; RESTRICT says out loud what the schema
    // already meant.
    await queryRunner.query(`
      DO $$
      DECLARE constraint_name text;
      BEGIN
        SELECT con.conname INTO constraint_name
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE con.contype = 'f'
          AND rel.relname = 'divisions'
          AND nsp.nspname = ${schema.replace(/"/g, "'")}
          AND con.conkey = ARRAY[(
            SELECT attnum FROM pg_attribute
            WHERE attrelid = rel.oid AND attname = 'directorate_id'
          )]::smallint[];

        IF constraint_name IS NOT NULL THEN
          EXECUTE format('ALTER TABLE ${schema}.divisions DROP CONSTRAINT %I', constraint_name);
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      ALTER TABLE ${schema}.divisions
        ADD CONSTRAINT "FK_divisions_directorate_id"
        FOREIGN KEY (directorate_id) REFERENCES ${schema}.directorates(id) ON DELETE RESTRICT
    `);

    // Duplicate codes would make the unique index below fail with a message
    // that names an index rather than the rows at fault.
    await this.assertNoDuplicateCodes(queryRunner, schema, 'directorates');
    await this.assertNoDuplicateCodes(queryRunner, schema, 'divisions');

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_directorates_code_active"
        ON ${schema}.directorates USING btree (code) WHERE deleted_at IS NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_divisions_code_active"
        ON ${schema}.divisions USING btree (code) WHERE deleted_at IS NULL
    `);

    // 6.2 — master list of document kinds.
    await queryRunner.query(`
      CREATE TABLE ${schema}.document_types (
        id uuid DEFAULT gen_random_uuid() NOT NULL,
        created_at timestamptz DEFAULT now() NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL,
        code varchar(50) NOT NULL,
        name varchar(150) NOT NULL,
        CONSTRAINT "PK_document_types" PRIMARY KEY (id)
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_document_types_code"
        ON ${schema}.document_types USING btree (code)
    `);
    await queryRunner.query(`
      INSERT INTO ${schema}.document_types (code, name) VALUES
        ('AKTA', 'Akta'),
        ('PKS', 'Perjanjian Kerja Sama'),
        ('MOU', 'MOU'),
        ('SERTIFIKAT', 'Sertifikat'),
        ('FIT_PROPER', 'Fit & Proper Test'),
        ('NPWP', 'NPWP'),
        ('LAINNYA', 'Dokumen Lainnya')
      ON CONFLICT (code) DO NOTHING
    `);

    // 6.3 — documents. `CHK_documents_owner_unit` is the rule from spec section 5.1
    // expressed where it cannot be bypassed; the DTO checks the same thing
    // only so the client gets a readable message.
    await queryRunner.query(`
      CREATE TABLE ${schema}.documents (
        id uuid DEFAULT gen_random_uuid() NOT NULL,
        created_at timestamptz DEFAULT now() NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL,
        deleted_at timestamptz NULL,
        category varchar(20) NOT NULL,
        nama varchar(255) NOT NULL,
        penerbit varchar(255) NOT NULL,
        document_type_id uuid NOT NULL,
        nomor varchar(255) NOT NULL,
        tanggal_mulai date NOT NULL,
        tanggal_berakhir date NULL,
        directorate_id uuid NULL,
        division_id uuid NULL,
        status_mode varchar(10) DEFAULT 'auto' NOT NULL,
        status_manual varchar(10) NULL,
        current_version_id uuid NULL,
        created_by uuid NOT NULL,
        updated_by uuid NULL,
        deleted_by uuid NULL,
        CONSTRAINT "PK_documents" PRIMARY KEY (id),
        CONSTRAINT "FK_documents_document_type_id" FOREIGN KEY (document_type_id)
          REFERENCES ${schema}.document_types(id) ON DELETE RESTRICT,
        CONSTRAINT "FK_documents_directorate_id" FOREIGN KEY (directorate_id)
          REFERENCES ${schema}.directorates(id) ON DELETE RESTRICT,
        CONSTRAINT "FK_documents_division_id" FOREIGN KEY (division_id)
          REFERENCES ${schema}.divisions(id) ON DELETE RESTRICT,
        CONSTRAINT "FK_documents_created_by" FOREIGN KEY (created_by)
          REFERENCES ${schema}.users(id) ON DELETE RESTRICT,
        CONSTRAINT "FK_documents_updated_by" FOREIGN KEY (updated_by)
          REFERENCES ${schema}.users(id) ON DELETE SET NULL,
        CONSTRAINT "FK_documents_deleted_by" FOREIGN KEY (deleted_by)
          REFERENCES ${schema}.users(id) ON DELETE SET NULL,
        CONSTRAINT "CHK_documents_category" CHECK (category IN ('BIS', 'DIREKTORAT', 'DIVISI')),
        CONSTRAINT "CHK_documents_owner_unit" CHECK (
          (category = 'DIREKTORAT' AND directorate_id IS NOT NULL AND division_id IS NULL)
          OR (category = 'DIVISI' AND division_id IS NOT NULL AND directorate_id IS NULL)
          OR (category = 'BIS' AND NOT (directorate_id IS NOT NULL AND division_id IS NOT NULL))
        ),
        CONSTRAINT "CHK_documents_date_range" CHECK (
          tanggal_berakhir IS NULL OR tanggal_berakhir >= tanggal_mulai
        ),
        CONSTRAINT "CHK_documents_status_mode" CHECK (
          (status_mode = 'auto' AND status_manual IS NULL)
          OR (status_mode = 'manual' AND status_manual IN ('AKTIF', 'BERAKHIR'))
        )
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "IDX_documents_category" ON ${schema}.documents USING btree (category) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_directorate_id" ON ${schema}.documents USING btree (directorate_id) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_division_id" ON ${schema}.documents USING btree (division_id) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_document_type_id" ON ${schema}.documents USING btree (document_type_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_tanggal_mulai" ON ${schema}.documents USING btree (tanggal_mulai)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_tanggal_berakhir" ON ${schema}.documents USING btree (tanggal_berakhir)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_created_at" ON ${schema}.documents USING btree (created_at)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_nama_trgm" ON ${schema}.documents USING gin (nama ${trgmOps})`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_penerbit_trgm" ON ${schema}.documents USING gin (penerbit ${trgmOps})`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_nomor_trgm" ON ${schema}.documents USING gin (nomor ${trgmOps})`,
    );

    // 6.4 — one row per uploaded file. `search_vector` is generated by
    // PostgreSQL so it can never drift from the text beside it; the `left()`
    // guard keeps a very long document under the 1 MB tsvector ceiling (R-45).
    await queryRunner.query(`
      CREATE TABLE ${schema}.document_versions (
        id uuid DEFAULT gen_random_uuid() NOT NULL,
        created_at timestamptz DEFAULT now() NOT NULL,
        updated_at timestamptz DEFAULT now() NOT NULL,
        document_id uuid NOT NULL,
        version_no int4 NOT NULL,
        storage_key varchar(500) NOT NULL,
        original_name varchar(500) NOT NULL,
        extension varchar(20) NULL,
        mime_type varchar(255) NOT NULL,
        "size" int8 NOT NULL,
        checksum_sha256 char(64) NOT NULL,
        note varchar(500) NULL,
        uploaded_by uuid NOT NULL,
        extraction_status varchar(20) DEFAULT 'PENDING' NOT NULL,
        extraction_attempts int4 DEFAULT 0 NOT NULL,
        extraction_error varchar(1000) NULL,
        extraction_started_at timestamptz NULL,
        extracted_at timestamptz NULL,
        extracted_text text NULL,
        search_vector tsvector GENERATED ALWAYS AS (
          to_tsvector('simple'::regconfig, left(coalesce(extracted_text, ''), 500000))
        ) STORED,
        CONSTRAINT "PK_document_versions" PRIMARY KEY (id),
        CONSTRAINT "FK_document_versions_document_id" FOREIGN KEY (document_id)
          REFERENCES ${schema}.documents(id) ON DELETE RESTRICT,
        CONSTRAINT "FK_document_versions_uploaded_by" FOREIGN KEY (uploaded_by)
          REFERENCES ${schema}.users(id) ON DELETE RESTRICT,
        CONSTRAINT "CHK_document_versions_extraction_status" CHECK (
          extraction_status IN ('PENDING', 'PROCESSING', 'DONE', 'FAILED', 'NOT_APPLICABLE')
        )
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_document_versions_document_version" ON ${schema}.document_versions USING btree (document_id, version_no)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_document_versions_storage_key" ON ${schema}.document_versions USING btree (storage_key)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_document_versions_search_vector" ON ${schema}.document_versions USING gin (search_vector)`,
    );
    await queryRunner.query(`
      CREATE INDEX "IDX_document_versions_extraction_queue"
        ON ${schema}.document_versions USING btree (extraction_status, created_at)
        WHERE extraction_status IN ('PENDING', 'PROCESSING')
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_document_versions_checksum" ON ${schema}.document_versions USING btree (checksum_sha256)`,
    );

    // Added only now: the two tables reference each other, so this key cannot
    // exist until both do.
    await queryRunner.query(`
      ALTER TABLE ${schema}.documents
        ADD CONSTRAINT "FK_documents_current_version_id"
        FOREIGN KEY (current_version_id) REFERENCES ${schema}.document_versions(id) ON DELETE RESTRICT
    `);

    // 6.5 — the existing activity feed had no room for who, from where, or
    // with what outcome, none of which an audit trail can do without.
    await queryRunner.query(`
      ALTER TABLE ${schema}.activity_logs
        ADD COLUMN actor_id uuid NULL,
        ADD COLUMN target_id varchar NULL,
        ADD COLUMN result varchar(20) DEFAULT 'SUCCESS' NOT NULL,
        ADD COLUMN ip_address varchar(64) NULL,
        ADD COLUMN user_agent varchar(500) NULL,
        ADD COLUMN metadata jsonb NULL
    `);
    await queryRunner.query(`
      ALTER TABLE ${schema}.activity_logs
        ADD CONSTRAINT "CHK_activity_logs_result" CHECK (result IN ('SUCCESS', 'DENIED', 'FAILED'))
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_activity_logs_actor_id" ON ${schema}.activity_logs USING btree (actor_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_activity_logs_type_target_id" ON ${schema}.activity_logs USING btree ("type", target_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_activity_logs_created_at" ON ${schema}.activity_logs USING btree (created_at)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_activity_logs_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_activity_logs_type_target_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_activity_logs_actor_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.activity_logs DROP CONSTRAINT IF EXISTS "CHK_activity_logs_result"`,
    );
    await queryRunner.query(`
      ALTER TABLE ${schema}.activity_logs
        DROP COLUMN IF EXISTS metadata,
        DROP COLUMN IF EXISTS user_agent,
        DROP COLUMN IF EXISTS ip_address,
        DROP COLUMN IF EXISTS result,
        DROP COLUMN IF EXISTS target_id,
        DROP COLUMN IF EXISTS actor_id
    `);

    await queryRunner.query(
      `ALTER TABLE ${schema}.documents DROP CONSTRAINT IF EXISTS "FK_documents_current_version_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS ${schema}.document_versions`);
    await queryRunner.query(`DROP TABLE IF EXISTS ${schema}.documents`);
    await queryRunner.query(`DROP TABLE IF EXISTS ${schema}.document_types`);

    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."UQ_divisions_code_active"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."UQ_directorates_code_active"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.divisions DROP CONSTRAINT IF EXISTS "FK_divisions_directorate_id"`,
    );
    await queryRunner.query(`
      ALTER TABLE ${schema}.divisions
        ADD CONSTRAINT "FK_703b9db0f310547f7d9b333a4d3"
        FOREIGN KEY (directorate_id) REFERENCES ${schema}.directorates(id) ON DELETE SET NULL
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_users_division_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_users_directorate_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.users DROP CONSTRAINT IF EXISTS "FK_users_division_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.users DROP CONSTRAINT IF EXISTS "FK_users_directorate_id"`,
    );
    await queryRunner.query(`
      ALTER TABLE ${schema}.users
        DROP COLUMN IF EXISTS division_id,
        DROP COLUMN IF EXISTS directorate_id
    `);
  }

  private async assertNoDuplicateCodes(
    queryRunner: QueryRunner,
    schema: string,
    table: string,
  ): Promise<void> {
    const duplicates = (await queryRunner.query(`
      SELECT code FROM ${schema}.${table}
      WHERE deleted_at IS NULL
      GROUP BY code HAVING count(*) > 1
    `)) as { code: string }[];

    if (duplicates.length > 0) {
      const codes = duplicates.map((row) => row.code).join(', ');
      throw new Error(
        `Cannot create the unique index on ${table}.code: these codes appear more than once — ${codes}. Fix the duplicates and run the migration again.`,
      );
    }
  }
}
