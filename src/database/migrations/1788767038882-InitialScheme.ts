import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialScheme1788767038882 implements MigrationInterface {
    name = 'InitialScheme1788767038882'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "default"."activity_logs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "actor" character varying NOT NULL, "type" character varying NOT NULL, "action" character varying NOT NULL, "target" character varying NOT NULL, CONSTRAINT "PK_f25287b6140c5ba18d38776a796" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "default"."users" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "username" character varying NOT NULL, "display_name" character varying NOT NULL, "email" character varying NOT NULL, "password_hash" character varying NOT NULL, "avatar_url" character varying, "phone" character varying, "job_title" character varying, "status" character varying NOT NULL DEFAULT 'active', "last_login_at" TIMESTAMP WITH TIME ZONE, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_users_username_active" ON "default"."users"  ("username") WHERE deleted_at IS NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_users_email_active" ON "default"."users"  ("email") WHERE deleted_at IS NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_3676155292d72c67cd4e090514" ON "default"."users"  ("status") `);
        await queryRunner.query(`CREATE TABLE "default"."roles" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "code" character varying NOT NULL, "description" character varying NOT NULL DEFAULT '', "status" character varying NOT NULL DEFAULT 'active', "is_system" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_f6d54f95c31b73fb1bdd8e91d0" ON "default"."roles"  ("code") `);
        await queryRunner.query(`CREATE INDEX "IDX_14958a120176d4e1e8be423977" ON "default"."roles"  ("status") `);
        await queryRunner.query(`CREATE TABLE "default"."permissions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "key" character varying NOT NULL, "name" character varying NOT NULL, "module" character varying NOT NULL, "resource" character varying NOT NULL, "action" character varying NOT NULL, "description" character varying NOT NULL DEFAULT '', "status" character varying NOT NULL DEFAULT 'active', CONSTRAINT "PK_920331560282b8bd21bb02290df" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_017943867ed5ceef9c03edd974" ON "default"."permissions"  ("key") `);
        await queryRunner.query(`CREATE INDEX "IDX_8b634526cdd01f2adba6c7ac07" ON "default"."permissions"  ("module") `);
        await queryRunner.query(`CREATE INDEX "IDX_bbf6febffd0f64508b38a2cd51" ON "default"."permissions"  ("status") `);
        await queryRunner.query(`CREATE TABLE "default"."uploads" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "filename" character varying NOT NULL, "original_name" character varying NOT NULL, "mime_type" character varying NOT NULL, "size" bigint NOT NULL, "path" character varying NOT NULL, "owner_id" character varying, CONSTRAINT "PK_d1781d1eedd7459314f60f39bd3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_4dfa98b9e12204ea0f0f712f30" ON "default"."uploads"  ("owner_id") `);
        await queryRunner.query(`CREATE TABLE "default"."user_roles" ("users_id" uuid NOT NULL, "roles_id" uuid NOT NULL, CONSTRAINT "PK_65ec3daed53f391c53df7e2e8fb" PRIMARY KEY ("users_id", "roles_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_8e1215206acb19f1c38dbda909" ON "default"."user_roles"  ("users_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_4a08d003e00caf075a4a212d23" ON "default"."user_roles"  ("roles_id") `);
        await queryRunner.query(`CREATE TABLE "default"."role_permissions" ("roles_id" uuid NOT NULL, "permissions_id" uuid NOT NULL, CONSTRAINT "PK_3a2404462ad8373a26704fb1f1c" PRIMARY KEY ("roles_id", "permissions_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ad074b0f95ff0488162868be2c" ON "default"."role_permissions"  ("roles_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_bae04782e4d2b4d4c978528970" ON "default"."role_permissions"  ("permissions_id") `);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_8e1215206acb19f1c38dbda9091" FOREIGN KEY ("users_id") REFERENCES "default"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" ADD CONSTRAINT "FK_4a08d003e00caf075a4a212d23d" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_ad074b0f95ff0488162868be2c7" FOREIGN KEY ("roles_id") REFERENCES "default"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" ADD CONSTRAINT "FK_bae04782e4d2b4d4c978528970c" FOREIGN KEY ("permissions_id") REFERENCES "default"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_bae04782e4d2b4d4c978528970c"`);
        await queryRunner.query(`ALTER TABLE "default"."role_permissions" DROP CONSTRAINT "FK_ad074b0f95ff0488162868be2c7"`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_4a08d003e00caf075a4a212d23d"`);
        await queryRunner.query(`ALTER TABLE "default"."user_roles" DROP CONSTRAINT "FK_8e1215206acb19f1c38dbda9091"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_bae04782e4d2b4d4c978528970"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_ad074b0f95ff0488162868be2c"`);
        await queryRunner.query(`DROP TABLE "default"."role_permissions"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_4a08d003e00caf075a4a212d23"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_8e1215206acb19f1c38dbda909"`);
        await queryRunner.query(`DROP TABLE "default"."user_roles"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_4dfa98b9e12204ea0f0f712f30"`);
        await queryRunner.query(`DROP TABLE "default"."uploads"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_bbf6febffd0f64508b38a2cd51"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_8b634526cdd01f2adba6c7ac07"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_017943867ed5ceef9c03edd974"`);
        await queryRunner.query(`DROP TABLE "default"."permissions"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_14958a120176d4e1e8be423977"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_f6d54f95c31b73fb1bdd8e91d0"`);
        await queryRunner.query(`DROP TABLE "default"."roles"`);
        await queryRunner.query(`DROP INDEX "default"."IDX_3676155292d72c67cd4e090514"`);
        await queryRunner.query(`DROP INDEX "default"."UQ_users_email_active"`);
        await queryRunner.query(`DROP INDEX "default"."UQ_users_username_active"`);
        await queryRunner.query(`DROP TABLE "default"."users"`);
        await queryRunner.query(`DROP TABLE "default"."activity_logs"`);
    }

}
