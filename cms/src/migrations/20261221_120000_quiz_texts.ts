import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "quizzes" ADD COLUMN "manager_name" varchar;
  ALTER TABLE "quizzes" ADD COLUMN "manager_role" varchar;
  ALTER TABLE "quizzes" ADD COLUMN "manager_text" varchar;
  ALTER TABLE "quizzes" ADD COLUMN "final_title" varchar;
  ALTER TABLE "quizzes" ADD COLUMN "final_text" varchar;
  ALTER TABLE "quizzes" ADD COLUMN "final_cta_label" varchar;
  ALTER TABLE "quizzes" ADD COLUMN "final_cta_href" varchar;
  ALTER TABLE "_quizzes_v" ADD COLUMN "version_manager_name" varchar;
  ALTER TABLE "_quizzes_v" ADD COLUMN "version_manager_role" varchar;
  ALTER TABLE "_quizzes_v" ADD COLUMN "version_manager_text" varchar;
  ALTER TABLE "_quizzes_v" ADD COLUMN "version_final_title" varchar;
  ALTER TABLE "_quizzes_v" ADD COLUMN "version_final_text" varchar;
  ALTER TABLE "_quizzes_v" ADD COLUMN "version_final_cta_label" varchar;
  ALTER TABLE "_quizzes_v" ADD COLUMN "version_final_cta_href" varchar;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "quizzes" DROP COLUMN "manager_name";
  ALTER TABLE "quizzes" DROP COLUMN "manager_role";
  ALTER TABLE "quizzes" DROP COLUMN "manager_text";
  ALTER TABLE "quizzes" DROP COLUMN "final_title";
  ALTER TABLE "quizzes" DROP COLUMN "final_text";
  ALTER TABLE "quizzes" DROP COLUMN "final_cta_label";
  ALTER TABLE "quizzes" DROP COLUMN "final_cta_href";
  ALTER TABLE "_quizzes_v" DROP COLUMN "version_manager_name";
  ALTER TABLE "_quizzes_v" DROP COLUMN "version_manager_role";
  ALTER TABLE "_quizzes_v" DROP COLUMN "version_manager_text";
  ALTER TABLE "_quizzes_v" DROP COLUMN "version_final_title";
  ALTER TABLE "_quizzes_v" DROP COLUMN "version_final_text";
  ALTER TABLE "_quizzes_v" DROP COLUMN "version_final_cta_label";
  ALTER TABLE "_quizzes_v" DROP COLUMN "version_final_cta_href";
  `)
}
