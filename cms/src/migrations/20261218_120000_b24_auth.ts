import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE "b24_auth" (
    "id" serial PRIMARY KEY NOT NULL,
    "key" varchar NOT NULL,
    "access_token" varchar,
    "refresh_token" varchar,
    "expires_at" timestamp(3) with time zone
  );
  CREATE UNIQUE INDEX "b24_auth_key_idx" ON "b24_auth" USING btree ("key");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE "b24_auth" CASCADE;`)
}
