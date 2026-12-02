import { MigrationInterface, QueryRunner } from 'typeorm';
import { documentStatusSql } from '../../common/constants/document.constants';

function schemaOf(queryRunner: QueryRunner): string {
  return (
    (queryRunner.connection.options as { schema?: string }).schema ?? 'default'
  );
}

/**
 * - `users.can_view_branch_documents` / `can_view_shareholder_documents`:
 *   per-account access to the restricted document categories.
 * - `documents.status`: the effective status, now stored. Backfilled from the
 *   same rule the list used to compute on the fly (`documentStatusSql`).
 * - SHAREHOLDER category (no owner unit).
 * - `notifications` (in-app bell) and `document_expiry_reminders` (which
 *   expiry notices were already sent).
 */
export class AddUserDocumentAccessStatusNotifications1790400000000 implements MigrationInterface {
  name = 'AddUserDocumentAccessStatusNotifications1790400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    // --- user access flags -----------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE ${schema}."users" ADD "can_view_branch_documents" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."users" ADD "can_view_shareholder_documents" boolean NOT NULL DEFAULT false`,
    );

    // --- stored status ----------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD "status" character varying(10) NOT NULL DEFAULT 'AKTIF'`,
    );
    await queryRunner.query(
      `UPDATE ${schema}."documents" d SET status = ${documentStatusSql('d', process.env.APP_TIMEZONE ?? 'Asia/Jakarta')}`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_status" CHECK (status IN ('AKTIF', 'BERAKHIR'))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_status" ON ${schema}."documents" ("status") WHERE deleted_at IS NULL`,
    );

    // --- SHAREHOLDER category ---------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_category"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_category" CHECK (category IN ('BIS', 'DIREKTORAT', 'DIVISI', 'BRANCH', 'SHAREHOLDER'))`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_owner_unit"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_owner_unit" CHECK ((category = 'DIREKTORAT' AND directorate_id IS NOT NULL AND division_id IS NULL AND branch_id IS NULL)
   OR (category = 'DIVISI' AND division_id IS NOT NULL AND directorate_id IS NULL AND branch_id IS NULL)
   OR (category = 'BRANCH' AND branch_id IS NOT NULL AND directorate_id IS NULL AND division_id IS NULL)
   OR (category = 'SHAREHOLDER' AND branch_id IS NULL AND directorate_id IS NULL AND division_id IS NULL)
   OR (category = 'BIS' AND branch_id IS NULL AND NOT (directorate_id IS NOT NULL AND division_id IS NOT NULL)))`,
    );

    // --- notifications ----------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE ${schema}."notifications" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "type" character varying(40) NOT NULL, "title" character varying(255) NOT NULL, "body" text NOT NULL, "document_id" uuid, "read_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_user_read" ON ${schema}."notifications" ("user_id", "read_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."notifications" ADD CONSTRAINT "FK_9a8a82462cab47c73d25f49261f" FOREIGN KEY ("user_id") REFERENCES ${schema}."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    // --- expiry reminders -------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE ${schema}."document_expiry_reminders" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "document_id" uuid NOT NULL, "tanggal_berakhir" date NOT NULL, "kind" character varying(20) NOT NULL, "sent_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7435f4b4a2d76ae514a0d4da552" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_document_expiry_reminders_doc_date_kind" ON ${schema}."document_expiry_reminders" ("document_id", "tanggal_berakhir", "kind")`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."document_expiry_reminders" ADD CONSTRAINT "FK_70c80254619b1b7e63486b4c67f" FOREIGN KEY ("document_id") REFERENCES ${schema}."documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    // Documents that had already expired before this deploy are marked as
    // notified, so the first worker run does not flood every user with
    // "expired" notices for the whole backlog. Documents inside the H-30
    // window still get their reminder.
    await queryRunner.query(
      `INSERT INTO ${schema}."document_expiry_reminders" (document_id, tanggal_berakhir, kind)
       SELECT id, tanggal_berakhir, 'EXPIRED' FROM ${schema}."documents"
       WHERE deleted_at IS NULL AND status = 'BERAKHIR' AND tanggal_berakhir IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    const [{ count }] = (await queryRunner.query(
      `SELECT count(*)::int AS count FROM ${schema}."documents" WHERE category = 'SHAREHOLDER'`,
    )) as { count: number }[];
    if (count > 0) {
      throw new Error(
        `Cannot revert: ${count} SHAREHOLDER document(s) exist. Re-categorise or remove them first.`,
      );
    }

    await queryRunner.query(
      `DROP TABLE IF EXISTS ${schema}."document_expiry_reminders"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS ${schema}."notifications"`);

    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_owner_unit"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_owner_unit" CHECK ((category = 'DIREKTORAT' AND directorate_id IS NOT NULL AND division_id IS NULL AND branch_id IS NULL)
   OR (category = 'DIVISI' AND division_id IS NOT NULL AND directorate_id IS NULL AND branch_id IS NULL)
   OR (category = 'BRANCH' AND branch_id IS NOT NULL AND directorate_id IS NULL AND division_id IS NULL)
   OR (category = 'BIS' AND branch_id IS NULL AND NOT (directorate_id IS NOT NULL AND division_id IS NOT NULL)))`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_category"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" ADD CONSTRAINT "CHK_documents_category" CHECK (category IN ('BIS', 'DIREKTORAT', 'DIVISI', 'BRANCH'))`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS ${schema}."IDX_documents_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP CONSTRAINT "CHK_documents_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."documents" DROP COLUMN "status"`,
    );

    await queryRunner.query(
      `ALTER TABLE ${schema}."users" DROP COLUMN "can_view_shareholder_documents"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}."users" DROP COLUMN "can_view_branch_documents"`,
    );
  }
}
