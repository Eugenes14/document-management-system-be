import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterDocumentTypeTable1789436791774 implements MigrationInterface {
  name = 'AlterDocumentTypeTable1789436791774';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" DROP CONSTRAINT "FK_divisions_directorate_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" DROP CONSTRAINT "FK_users_directorate_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" DROP CONSTRAINT "FK_users_division_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_documents_document_type_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_documents_directorate_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_documents_division_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_documents_created_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_documents_updated_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_documents_deleted_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_documents_current_version_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "FK_document_versions_document_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "FK_document_versions_uploaded_by"`,
    );
    await queryRunner.query(`DROP INDEX "default"."UQ_divisions_code_active"`);
    await queryRunner.query(
      `DROP INDEX "default"."UQ_directorates_code_active"`,
    );
    await queryRunner.query(`DROP INDEX "default"."IDX_documents_nama_trgm"`);
    await queryRunner.query(
      `DROP INDEX "default"."IDX_documents_penerbit_trgm"`,
    );
    await queryRunner.query(`DROP INDEX "default"."IDX_documents_nomor_trgm"`);
    await queryRunner.query(
      `DROP INDEX "default"."IDX_document_versions_search_vector"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" DROP CONSTRAINT "CHK_activity_logs_result"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "CHK_documents_category"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "CHK_documents_owner_unit"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "CHK_documents_date_range"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "CHK_documents_status_mode"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "CHK_document_versions_extraction_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP COLUMN "search_vector"`,
    );
    await queryRunner.query(
      `DELETE FROM "default"."typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "database" = $3 AND "schema" = $4 AND "table" = $5`,
      [
        'GENERATED_COLUMN',
        'search_vector',
        'dms',
        'default',
        'document_versions',
      ],
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ADD "deleted_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_bae04782e4d2b4d4c978528970c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."permissions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."permissions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_ad074b0f95ff0488162868be2c7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_4a08d003e00caf075a4a212d23d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."roles" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."roles" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_8e1215206acb19f1c38dbda9091"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" DROP CONSTRAINT "FK_58f1aedec6594acab019de31d2b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" DROP CONSTRAINT "FK_a69000e2e3856486e3a1bcb3ed4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."uploads" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."uploads" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ADD CONSTRAINT "FK_a69000e2e3856486e3a1bcb3ed4" FOREIGN KEY ("head_user_id") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ADD CONSTRAINT "FK_703b9db0f310547f7d9b333a4d3" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ADD CONSTRAINT "FK_d110e41278849ded1d7ad2277af" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ADD CONSTRAINT "FK_46cb7d993da1fac77fca2cbb79e" FOREIGN KEY ("division_id") REFERENCES "default"."divisions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ADD CONSTRAINT "FK_58f1aedec6594acab019de31d2b" FOREIGN KEY ("head_user_id") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_5e174bbf5fb523874f836c425e9" FOREIGN KEY ("document_type_id") REFERENCES "default"."document_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_6062a564c7869b646b1dfd86487" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_697e16aec92e5d19a836ddb2be1" FOREIGN KEY ("division_id") REFERENCES "default"."divisions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_a1f222cacfdd65e4b28e7b3c9f6" FOREIGN KEY ("current_version_id") REFERENCES "default"."document_versions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_14371caaff44d0801b59b284166" FOREIGN KEY ("created_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_26bb43df7679eb460871524260c" FOREIGN KEY ("updated_by") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "FK_ac75577bca976d6d581b0f459b6" FOREIGN KEY ("document_id") REFERENCES "default"."documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "FK_3d213e52561610b751922e36e8a" FOREIGN KEY ("uploaded_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_ad074b0f95ff0488162868be2c7" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_bae04782e4d2b4d4c978528970c" FOREIGN KEY ("permissions_id") REFERENCES "default"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_8e1215206acb19f1c38dbda9091" FOREIGN KEY ("users_id") REFERENCES "default"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_4a08d003e00caf075a4a212d23d" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_4a08d003e00caf075a4a212d23d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_8e1215206acb19f1c38dbda9091"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_bae04782e4d2b4d4c978528970c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_ad074b0f95ff0488162868be2c7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "FK_3d213e52561610b751922e36e8a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "FK_ac75577bca976d6d581b0f459b6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_26bb43df7679eb460871524260c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_14371caaff44d0801b59b284166"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_a1f222cacfdd65e4b28e7b3c9f6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_697e16aec92e5d19a836ddb2be1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_6062a564c7869b646b1dfd86487"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_5e174bbf5fb523874f836c425e9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" DROP CONSTRAINT "FK_58f1aedec6594acab019de31d2b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" DROP CONSTRAINT "FK_46cb7d993da1fac77fca2cbb79e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" DROP CONSTRAINT "FK_d110e41278849ded1d7ad2277af"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" DROP CONSTRAINT "FK_703b9db0f310547f7d9b333a4d3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" DROP CONSTRAINT "FK_a69000e2e3856486e3a1bcb3ed4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."uploads" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."uploads" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ADD CONSTRAINT "FK_a69000e2e3856486e3a1bcb3ed4" FOREIGN KEY ("head_user_id") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ADD CONSTRAINT "FK_58f1aedec6594acab019de31d2b" FOREIGN KEY ("head_user_id") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_8e1215206acb19f1c38dbda9091" FOREIGN KEY ("users_id") REFERENCES "default"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."roles" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."roles" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_4a08d003e00caf075a4a212d23d" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_ad074b0f95ff0488162868be2c7" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."permissions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."permissions" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_bae04782e4d2b4d4c978528970c" FOREIGN KEY ("permissions_id") REFERENCES "default"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" DROP COLUMN "deleted_at"`,
    );
    await queryRunner.query(
      `INSERT INTO "default"."typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        'dms',
        'default',
        'document_versions',
        'GENERATED_COLUMN',
        'search_vector',
        '',
      ],
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD "search_vector" tsvector`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "CHK_document_versions_extraction_status" CHECK (((extraction_status)::text = ANY ((ARRAY['PENDING'::character varying, 'PROCESSING'::character varying, 'DONE'::character varying, 'FAILED'::character varying, 'NOT_APPLICABLE'::character varying])::text[])))`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "CHK_documents_status_mode" CHECK (((((status_mode)::text = 'auto'::text) AND (status_manual IS NULL)) OR (((status_mode)::text = 'manual'::text) AND ((status_manual)::text = ANY ((ARRAY['AKTIF'::character varying, 'BERAKHIR'::character varying])::text[])))))`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "CHK_documents_date_range" CHECK (((tanggal_berakhir IS NULL) OR (tanggal_berakhir >= tanggal_mulai)))`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "CHK_documents_owner_unit" CHECK (((((category)::text = 'DIREKTORAT'::text) AND (directorate_id IS NOT NULL) AND (division_id IS NULL)) OR (((category)::text = 'DIVISI'::text) AND (division_id IS NOT NULL) AND (directorate_id IS NULL)) OR (((category)::text = 'BIS'::text) AND (NOT ((directorate_id IS NOT NULL) AND (division_id IS NOT NULL))))))`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "CHK_documents_category" CHECK (((category)::text = ANY ((ARRAY['BIS'::character varying, 'DIREKTORAT'::character varying, 'DIVISI'::character varying])::text[])))`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ADD CONSTRAINT "CHK_activity_logs_result" CHECK (((result)::text = ANY ((ARRAY['SUCCESS'::character varying, 'DENIED'::character varying, 'FAILED'::character varying])::text[])))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_document_versions_search_vector" ON "default"."document_versions" USING gin ("search_vector") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_nomor_trgm" ON "default"."documents" USING gin ("nomor") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_penerbit_trgm" ON "default"."documents" USING gin ("penerbit") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_nama_trgm" ON "default"."documents" USING gin ("nama") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_directorates_code_active" ON "default"."directorates" USING btree ("code") WHERE (deleted_at IS NULL)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_divisions_code_active" ON "default"."divisions" USING btree ("code") WHERE (deleted_at IS NULL)`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "FK_document_versions_uploaded_by" FOREIGN KEY ("uploaded_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "FK_document_versions_document_id" FOREIGN KEY ("document_id") REFERENCES "default"."documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_documents_current_version_id" FOREIGN KEY ("current_version_id") REFERENCES "default"."document_versions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_documents_deleted_by" FOREIGN KEY ("deleted_by") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_documents_updated_by" FOREIGN KEY ("updated_by") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_documents_created_by" FOREIGN KEY ("created_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_documents_division_id" FOREIGN KEY ("division_id") REFERENCES "default"."divisions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_documents_directorate_id" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_documents_document_type_id" FOREIGN KEY ("document_type_id") REFERENCES "default"."document_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ADD CONSTRAINT "FK_users_division_id" FOREIGN KEY ("division_id") REFERENCES "default"."divisions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ADD CONSTRAINT "FK_users_directorate_id" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ADD CONSTRAINT "FK_divisions_directorate_id" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }
}
