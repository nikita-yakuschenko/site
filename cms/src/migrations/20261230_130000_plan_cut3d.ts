import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// 3D-разрез этажа рядом с планировкой: колонки только добавляются, старые
// записи остаются NULL и читаются предыдущей версией CMS как раньше.

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "projects_plans_floors" ADD COLUMN "cut3d_id" integer;
  ALTER TABLE "projects_plans_floors" ADD COLUMN "primary_image" varchar;
  ALTER TABLE "_projects_v_version_plans_floors" ADD COLUMN "cut3d_id" integer;
  ALTER TABLE "_projects_v_version_plans_floors" ADD COLUMN "primary_image" varchar;
  ALTER TABLE "projects_plans_floors" ADD CONSTRAINT "projects_plans_floors_cut3d_id_media_id_fk" FOREIGN KEY ("cut3d_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_version_plans_floors" ADD CONSTRAINT "_projects_v_version_plans_floors_cut3d_id_media_id_fk" FOREIGN KEY ("cut3d_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "projects_plans_floors_cut3d_idx" ON "projects_plans_floors" USING btree ("cut3d_id");
  CREATE INDEX "_projects_v_version_plans_floors_cut3d_idx" ON "_projects_v_version_plans_floors" USING btree ("cut3d_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP INDEX "projects_plans_floors_cut3d_idx";
  DROP INDEX "_projects_v_version_plans_floors_cut3d_idx";
  ALTER TABLE "projects_plans_floors" DROP CONSTRAINT "projects_plans_floors_cut3d_id_media_id_fk";
  ALTER TABLE "_projects_v_version_plans_floors" DROP CONSTRAINT "_projects_v_version_plans_floors_cut3d_id_media_id_fk";
  ALTER TABLE "projects_plans_floors" DROP COLUMN "cut3d_id";
  ALTER TABLE "projects_plans_floors" DROP COLUMN "primary_image";
  ALTER TABLE "_projects_v_version_plans_floors" DROP COLUMN "cut3d_id";
  ALTER TABLE "_projects_v_version_plans_floors" DROP COLUMN "primary_image";`)
}
