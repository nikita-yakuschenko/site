import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE "journal_reactions" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar NOT NULL,
    "shares" numeric DEFAULT 0,
    "voters" jsonb DEFAULT '[]'::jsonb
  );
  CREATE UNIQUE INDEX "journal_reactions_slug_idx" ON "journal_reactions" USING btree ("slug");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE "journal_reactions" CASCADE;`)
}
