import { MigrationInterface, QueryRunner } from 'typeorm';

function schemaOf(queryRunner: QueryRunner): string {
  return (
    (queryRunner.connection.options as { schema?: string }).schema ?? 'default'
  );
}

/**
 * Department-head approval chain.
 *
 * - `priority_approvers`: the ordered list of project owners who approve
 *   after the division head.
 * - `user_approval_requests` / `user_approval_steps`: one request per run of
 *   the chain, one step per approver.
 *
 * Generated from the entities and trimmed to these three tables only — the
 * raw diff also carried unrelated drift (FK re-creation, id defaults, and a
 * `document_types.description` drop) that must not ride along here.
 */
export class AddUserApproval1790142552322 implements MigrationInterface {
  name = 'AddUserApproval1790142552322';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    await queryRunner.query(
      `CREATE TABLE ${schema}."priority_approvers" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" uuid NOT NULL, "sequence" integer NOT NULL, "description" character varying NOT NULL DEFAULT '', "status" character varying NOT NULL DEFAULT 'active', "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_f96a0ba7afc046151654dd2f447" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_priority_approvers_user_active" ON ${schema}."priority_approvers" ("user_id") WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_priority_approvers_sequence_active" ON ${schema}."priority_approvers" ("sequence") WHERE deleted_at IS NULL`,
    );

    await queryRunner.query(
      `CREATE TABLE ${schema}."user_approval_requests" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" uuid NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'pending', "current_step" integer NOT NULL DEFAULT '1', "total_steps" integer NOT NULL, "requested_by_id" uuid, "completed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_user_approval_requests_status" CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')), CONSTRAINT "PK_d3524dfd6c8ddc81823212aa27b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_user_approval_requests_user_status" ON ${schema}."user_approval_requests" ("user_id", "status")`,
    );

    await queryRunner.query(
      `CREATE TABLE ${schema}."user_approval_steps" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "request_id" uuid NOT NULL, "step_order" integer NOT NULL, "approver_type" character varying(30) NOT NULL, "division_id" uuid, "approver_user_id" uuid, "status" character varying(20) NOT NULL DEFAULT 'waiting', "acted_by_id" uuid, "acted_at" TIMESTAMP WITH TIME ZONE, "note" text, CONSTRAINT "UQ_user_approval_steps_request_order" UNIQUE ("request_id", "step_order"), CONSTRAINT "CHK_user_approval_steps_approver_type" CHECK (approver_type IN ('division_head', 'priority_approver')), CONSTRAINT "CHK_user_approval_steps_status" CHECK (status IN ('waiting', 'pending', 'approved', 'rejected', 'skipped')), CONSTRAINT "PK_9c06ac382302bf1e9c7c53df09c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_user_approval_steps_acted_by" ON ${schema}."user_approval_steps" ("acted_by_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_user_approval_steps_status_division" ON ${schema}."user_approval_steps" ("status", "division_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_user_approval_steps_status_approver" ON ${schema}."user_approval_steps" ("status", "approver_user_id")`,
    );

    await queryRunner.query(
      `ALTER TABLE ${schema}."priority_approvers" ADD CONSTRAINT "FK_e00523278f043c48dd1481ff529" FOREIGN KEY ("user_id") REFERENCES ${schema}."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."user_approval_requests" ADD CONSTRAINT "FK_214026fa227381a783dc867928d" FOREIGN KEY ("user_id") REFERENCES ${schema}."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."user_approval_requests" ADD CONSTRAINT "FK_e09a16add5f4debb5f087bcdc2f" FOREIGN KEY ("requested_by_id") REFERENCES ${schema}."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."user_approval_steps" ADD CONSTRAINT "FK_2aca3efa83ba9611e38198aaab9" FOREIGN KEY ("request_id") REFERENCES ${schema}."user_approval_requests"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."user_approval_steps" ADD CONSTRAINT "FK_ec3265d133378f59e0d4bace085" FOREIGN KEY ("division_id") REFERENCES ${schema}."divisions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."user_approval_steps" ADD CONSTRAINT "FK_0c901cf9829f1a5105170ce047d" FOREIGN KEY ("approver_user_id") REFERENCES ${schema}."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."user_approval_steps" ADD CONSTRAINT "FK_10c1a4fde77c5026107f6bc1f7a" FOREIGN KEY ("acted_by_id") REFERENCES ${schema}."users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    // Dropping a table drops its indexes and outgoing foreign keys with it.
    await queryRunner.query(
      `DROP TABLE IF EXISTS ${schema}."user_approval_steps"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS ${schema}."user_approval_requests"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS ${schema}."priority_approvers"`,
    );
  }
}
