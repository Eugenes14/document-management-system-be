import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDivisionTable1788852495339 implements MigrationInterface {
    name = 'AddDivisionTable1788852495339'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "default"."divisions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "description" character varying NOT NULL DEFAULT '', CONSTRAINT "PK_c1f864477b3fd0954564108ed96" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_9f6740ab8384ad72ec1da19a66" ON "default"."divisions"  ("name") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "default"."IDX_9f6740ab8384ad72ec1da19a66"`);
        await queryRunner.query(`DROP TABLE "default"."divisions"`);
    }

}
