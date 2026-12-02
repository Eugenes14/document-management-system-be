import { MigrationInterface, QueryRunner } from 'typeorm';

function schemaOf(queryRunner: QueryRunner): string {
  return (
    (queryRunner.connection.options as { schema?: string }).schema ?? 'default'
  );
}

/**
 * Drops `head_user_id` from directorates and divisions.
 *
 * Unit membership now lives on the user (`users.directorate_id` /
 * `users.division_id`), and that is what document visibility is built on. A
 * second, unrelated "head" pointer on the unit could disagree with it and
 * nothing reads it any more.
 *
 * `down` restores the columns and foreign keys but not the values — the
 * previous head assignments are gone once `up` has run.
 */
export class DropUnitHeadUser1789600000000 implements MigrationInterface {
  name = 'DropUnitHeadUser1789600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    await queryRunner.query(
      `ALTER TABLE ${schema}.directorates DROP CONSTRAINT IF EXISTS "FK_58f1aedec6594acab019de31d2b"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.divisions DROP CONSTRAINT IF EXISTS "FK_a69000e2e3856486e3a1bcb3ed4"`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.directorates DROP COLUMN IF EXISTS head_user_id`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.divisions DROP COLUMN IF EXISTS head_user_id`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = `"${schemaOf(queryRunner)}"`;

    await queryRunner.query(
      `ALTER TABLE ${schema}.directorates ADD COLUMN IF NOT EXISTS head_user_id uuid NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE ${schema}.divisions ADD COLUMN IF NOT EXISTS head_user_id uuid NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE ${schema}.directorates
        ADD CONSTRAINT "FK_58f1aedec6594acab019de31d2b"
        FOREIGN KEY (head_user_id) REFERENCES ${schema}.users(id) ON DELETE SET NULL
    `);
    await queryRunner.query(`
      ALTER TABLE ${schema}.divisions
        ADD CONSTRAINT "FK_a69000e2e3856486e3a1bcb3ed4"
        FOREIGN KEY (head_user_id) REFERENCES ${schema}.users(id) ON DELETE SET NULL
    `);
  }
}
