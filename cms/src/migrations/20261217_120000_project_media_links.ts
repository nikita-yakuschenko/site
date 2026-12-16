import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// Медиа-связь рядом с устаревшими текстовыми URL: колонки только добавляются,
// старые строки не меняются и остаются читаемыми предыдущей версией CMS.

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "projects_about" ADD COLUMN "image_media_id" integer;
  ALTER TABLE "projects_floor_plans" ADD COLUMN "image_media_id" integer;
  ALTER TABLE "_projects_v_version_about" ADD COLUMN "image_media_id" integer;
  ALTER TABLE "_projects_v_version_floor_plans" ADD COLUMN "image_media_id" integer;
  ALTER TABLE "projects_about" ADD CONSTRAINT "projects_about_image_media_id_media_id_fk" FOREIGN KEY ("image_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "projects_floor_plans" ADD CONSTRAINT "projects_floor_plans_image_media_id_media_id_fk" FOREIGN KEY ("image_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_version_about" ADD CONSTRAINT "_projects_v_version_about_image_media_id_media_id_fk" FOREIGN KEY ("image_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_version_floor_plans" ADD CONSTRAINT "_projects_v_version_floor_plans_image_media_id_media_id_fk" FOREIGN KEY ("image_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "projects_about_image_media_idx" ON "projects_about" USING btree ("image_media_id");
  CREATE INDEX "projects_floor_plans_image_media_idx" ON "projects_floor_plans" USING btree ("image_media_id");
  CREATE INDEX "_projects_v_version_about_image_media_idx" ON "_projects_v_version_about" USING btree ("image_media_id");
  CREATE INDEX "_projects_v_version_floor_plans_image_media_idx" ON "_projects_v_version_floor_plans" USING btree ("image_media_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP INDEX "projects_about_image_media_idx";
  DROP INDEX "projects_floor_plans_image_media_idx";
  DROP INDEX "_projects_v_version_about_image_media_idx";
  DROP INDEX "_projects_v_version_floor_plans_image_media_idx";
  ALTER TABLE "projects_about" DROP CONSTRAINT "projects_about_image_media_id_media_id_fk";
  ALTER TABLE "projects_floor_plans" DROP CONSTRAINT "projects_floor_plans_image_media_id_media_id_fk";
  ALTER TABLE "_projects_v_version_about" DROP CONSTRAINT "_projects_v_version_about_image_media_id_media_id_fk";
  ALTER TABLE "_projects_v_version_floor_plans" DROP CONSTRAINT "_projects_v_version_floor_plans_image_media_id_media_id_fk";
  ALTER TABLE "projects_about" DROP COLUMN "image_media_id";
  ALTER TABLE "projects_floor_plans" DROP COLUMN "image_media_id";
  ALTER TABLE "_projects_v_version_about" DROP COLUMN "image_media_id";
  ALTER TABLE "_projects_v_version_floor_plans" DROP COLUMN "image_media_id";`)
}
