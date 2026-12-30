import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE "metrica_offline_conversions" (
    "id" serial PRIMARY KEY NOT NULL,
    "deal_id" varchar NOT NULL,
    "counter_id" varchar NOT NULL,
    "goal" varchar NOT NULL,
    "identifier" varchar NOT NULL,
    "sent_at" timestamp(3) with time zone NOT NULL
  );
  CREATE UNIQUE INDEX "metrica_offline_conversions_deal_id_idx" ON "metrica_offline_conversions" USING btree ("deal_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE "metrica_offline_conversions" CASCADE;`)
}
