import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterDivisionTable1789092812976 implements MigrationInterface {
    name = 'AlterDivisionTable1789092812976'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "default"."IDX_9f6740ab8384ad72ec1da19a66"`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ADD "code" character varying NOT NULL`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ADD "directorate_id" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ADD "head_user_id" uuid`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ADD "deleted_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_bae04782e4d2b4d4c978528970c"`);
        await queryRunner.query(`ALTER TABLE "default"."permissions" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."permissions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_ad074b0f95ff0488162868be2c7"`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_4a08d003e00caf075a4a212d23d"`);
        await queryRunner.query(`ALTER TABLE "default"."roles" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."roles" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_8e1215206acb19f1c38dbda9091"`);
        await queryRunner.query(`ALTER TABLE "default"."directorates" DROP CONSTRAINT "FK_58f1aedec6594acab019de31d2b"`);
        await queryRunner.query(`ALTER TABLE "default"."users" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."users" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`);
        await queryRunner.query(`ALTER TABLE "default"."directorates" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."directorates" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`);
        await queryRunner.query(`ALTER TABLE "default"."uploads" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."uploads" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`);
        await queryRunner.query(`ALTER TABLE "default"."directorates" ADD CONSTRAINT "FK_58f1aedec6594acab019de31d2b" FOREIGN KEY ("head_user_id") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ADD CONSTRAINT "FK_a69000e2e3856486e3a1bcb3ed4" FOREIGN KEY ("head_user_id") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ADD CONSTRAINT "FK_703b9db0f310547f7d9b333a4d3" FOREIGN KEY ("directorate_id") REFERENCES "default"."directorates"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_ad074b0f95ff0488162868be2c7" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_bae04782e4d2b4d4c978528970c" FOREIGN KEY ("permissions_id") REFERENCES "default"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_8e1215206acb19f1c38dbda9091" FOREIGN KEY ("users_id") REFERENCES "default"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_4a08d003e00caf075a4a212d23d" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_4a08d003e00caf075a4a212d23d"`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_8e1215206acb19f1c38dbda9091"`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_bae04782e4d2b4d4c978528970c"`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_ad074b0f95ff0488162868be2c7"`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" DROP CONSTRAINT "FK_703b9db0f310547f7d9b333a4d3"`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" DROP CONSTRAINT "FK_a69000e2e3856486e3a1bcb3ed4"`);
        await queryRunner.query(`ALTER TABLE "default"."directorates" DROP CONSTRAINT "FK_58f1aedec6594acab019de31d2b"`);
        await queryRunner.query(`ALTER TABLE "default"."uploads" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."uploads" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "default"."directorates" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."directorates" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "default"."users" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."users" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "default"."directorates" ADD CONSTRAINT "FK_58f1aedec6594acab019de31d2b" FOREIGN KEY ("head_user_id") REFERENCES "default"."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_8e1215206acb19f1c38dbda9091" FOREIGN KEY ("users_id") REFERENCES "default"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."roles" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."roles" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_4a08d003e00caf075a4a212d23d" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_ad074b0f95ff0488162868be2c7" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."permissions" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."permissions" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_bae04782e4d2b4d4c978528970c" FOREIGN KEY ("permissions_id") REFERENCES "default"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "default"."activity_logs" ALTER COLUMN "id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" DROP COLUMN "deleted_at"`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" DROP COLUMN "head_user_id"`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" DROP COLUMN "directorate_id"`);
        await queryRunner.query(`ALTER TABLE "default"."divisions" DROP COLUMN "code"`);
        await queryRunner.query(`CREATE INDEX "IDX_9f6740ab8384ad72ec1da19a66" ON "default"."divisions" USING btree ("name") `);
    }

}
