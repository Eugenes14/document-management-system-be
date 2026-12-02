import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEmailDeliveryRecipients1789545307185 implements MigrationInterface {
  name = 'AddEmailDeliveryRecipients1789545307185';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Widened from a single address to a list. Done in place so queued and
    // already-sent rows keep their recipient instead of being dropped.
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD "to_emails" jsonb`,
    );
    await queryRunner.query(
      `UPDATE "default"."document_email_deliveries" SET "to_emails" = jsonb_build_array("to_email")`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ALTER COLUMN "to_emails" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" DROP COLUMN "to_email"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD "cc_emails" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" DROP CONSTRAINT "FK_d110e41278849ded1d7ad2277af"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" DROP CONSTRAINT "FK_703b9db0f310547f7d9b333a4d3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_6062a564c7869b646b1dfd86487"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" DROP CONSTRAINT "FK_46cb7d993da1fac77fca2cbb79e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_697e16aec92e5d19a836ddb2be1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_5e174bbf5fb523874f836c425e9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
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
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_14371caaff44d0801b59b284166"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_26bb43df7679eb460871524260c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_6e8f92451e0d2143f04daa161f7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "FK_3d213e52561610b751922e36e8a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" DROP CONSTRAINT "FK_f7ad860992c8965483458de89c9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_a1f222cacfdd65e4b28e7b3c9f6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" DROP CONSTRAINT "FK_6088c5d5fa5579c0d453e590a9c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "FK_ac75577bca976d6d581b0f459b6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" DROP CONSTRAINT "FK_d709c6792c18f042ebb285c53ee"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."uploads" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."uploads" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ADD CONSTRAINT "FK_703b9db0f310547f7d9b333a4d3" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ADD CONSTRAINT "FK_d110e41278849ded1d7ad2277af" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ADD CONSTRAINT "FK_46cb7d993da1fac77fca2cbb79e" FOREIGN KEY ("division_id") REFERENCES "default"."divisions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "FK_ac75577bca976d6d581b0f459b6" FOREIGN KEY ("document_id") REFERENCES "default"."documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "FK_3d213e52561610b751922e36e8a" FOREIGN KEY ("uploaded_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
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
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_6e8f92451e0d2143f04daa161f7" FOREIGN KEY ("deleted_by") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD CONSTRAINT "FK_d709c6792c18f042ebb285c53ee" FOREIGN KEY ("document_id") REFERENCES "default"."documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD CONSTRAINT "FK_6088c5d5fa5579c0d453e590a9c" FOREIGN KEY ("version_id") REFERENCES "default"."document_versions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD CONSTRAINT "FK_f7ad860992c8965483458de89c9" FOREIGN KEY ("requested_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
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
      `ALTER TABLE "default"."document_email_deliveries" DROP CONSTRAINT "FK_f7ad860992c8965483458de89c9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" DROP CONSTRAINT "FK_6088c5d5fa5579c0d453e590a9c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" DROP CONSTRAINT "FK_d709c6792c18f042ebb285c53ee"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" DROP CONSTRAINT "FK_6e8f92451e0d2143f04daa161f7"`,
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
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "FK_3d213e52561610b751922e36e8a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" DROP CONSTRAINT "FK_ac75577bca976d6d581b0f459b6"`,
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
      `ALTER TABLE "default"."uploads" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."uploads" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD CONSTRAINT "FK_d709c6792c18f042ebb285c53ee" FOREIGN KEY ("document_id") REFERENCES "default"."documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "FK_ac75577bca976d6d581b0f459b6" FOREIGN KEY ("document_id") REFERENCES "default"."documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD CONSTRAINT "FK_6088c5d5fa5579c0d453e590a9c" FOREIGN KEY ("version_id") REFERENCES "default"."document_versions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_a1f222cacfdd65e4b28e7b3c9f6" FOREIGN KEY ("current_version_id") REFERENCES "default"."document_versions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD CONSTRAINT "FK_f7ad860992c8965483458de89c9" FOREIGN KEY ("requested_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_versions" ADD CONSTRAINT "FK_3d213e52561610b751922e36e8a" FOREIGN KEY ("uploaded_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_6e8f92451e0d2143f04daa161f7" FOREIGN KEY ("deleted_by") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_26bb43df7679eb460871524260c" FOREIGN KEY ("updated_by") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_14371caaff44d0801b59b284166" FOREIGN KEY ("created_by") REFERENCES "default"."users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_8e1215206acb19f1c38dbda9091" FOREIGN KEY ("users_id") REFERENCES "default"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."roles" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."roles" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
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
      `ALTER TABLE "default"."permissions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_bae04782e4d2b4d4c978528970c" FOREIGN KEY ("permissions_id") REFERENCES "default"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_types" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_5e174bbf5fb523874f836c425e9" FOREIGN KEY ("document_type_id") REFERENCES "default"."document_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_697e16aec92e5d19a836ddb2be1" FOREIGN KEY ("division_id") REFERENCES "default"."divisions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ADD CONSTRAINT "FK_46cb7d993da1fac77fca2cbb79e" FOREIGN KEY ("division_id") REFERENCES "default"."divisions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."directorates" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."documents" ADD CONSTRAINT "FK_6062a564c7869b646b1dfd86487" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."divisions" ADD CONSTRAINT "FK_703b9db0f310547f7d9b333a4d3" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."users" ADD CONSTRAINT "FK_d110e41278849ded1d7ad2277af" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ADD "to_email" character varying(320)`,
    );
    await queryRunner.query(
      `UPDATE "default"."document_email_deliveries" SET "to_email" = coalesce("to_emails"->>0, '')`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" ALTER COLUMN "to_email" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" DROP COLUMN "cc_emails"`,
    );
    await queryRunner.query(
      `ALTER TABLE "default"."document_email_deliveries" DROP COLUMN "to_emails"`,
    );
  }
}
