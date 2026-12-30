import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Статус и причина отказа: «failed» не блокирует повторную отправку по событию или cron.
  await db.execute(sql`
  ALTER TABLE "metrica_offline_conversions" ADD COLUMN "status" varchar DEFAULT 'sent' NOT NULL;
  ALTER TABLE "metrica_offline_conversions" ADD COLUMN "error" varchar;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "metrica_offline_conversions" DROP COLUMN "status";
  ALTER TABLE "metrica_offline_conversions" DROP COLUMN "error";`)
}
