import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Новое значение перечисления появляется до колонок и до любых данных: в этой
  // миграции строки не пишутся, поэтому транзакция Payload безопасна.
  await db.execute(sql`ALTER TYPE "public"."enum_lead_delivery_mode" ADD VALUE IF NOT EXISTS 'bitrix';`)
  await db.execute(sql`
  ALTER TABLE "lead_delivery" ADD COLUMN "bitrix_category_id" varchar;
  ALTER TABLE "lead_delivery" ADD COLUMN "bitrix_stage_id" varchar;
  ALTER TABLE "lead_delivery" ADD COLUMN "bitrix_assigned_by_id" varchar;
  ALTER TABLE "lead_submissions" ADD COLUMN "external_id" varchar;
  ALTER TABLE "lead_submissions" ADD COLUMN "external_contact_id" varchar;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Значение enum не удаляется: Postgres не умеет убирать значения из перечисления.
  // Оно остаётся безвредным, пока режим bitrix не используется в настройках.
  await db.execute(sql`
  ALTER TABLE "lead_delivery" DROP COLUMN "bitrix_category_id";
  ALTER TABLE "lead_delivery" DROP COLUMN "bitrix_stage_id";
  ALTER TABLE "lead_delivery" DROP COLUMN "bitrix_assigned_by_id";
  ALTER TABLE "lead_submissions" DROP COLUMN "external_id";
  ALTER TABLE "lead_submissions" DROP COLUMN "external_contact_id";`)
}
