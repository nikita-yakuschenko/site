import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "project_prices" ALTER COLUMN "region" TYPE text USING "region"::text;

    UPDATE "project_prices" SET "region" = CASE "region"
      WHEN 'nn' THEN 'cashless-nn'
      WHEN 'special' THEN 'cash-nn'
      WHEN 'msk' THEN 'cashless-msk'
      WHEN 'special-msk' THEN 'cash-msk'
      WHEN 'dealer' THEN 'cashless-dealer'
      WHEN 'special-dealer' THEN 'cash-dealer'
      ELSE "region"
    END;

    UPDATE "project_prices"
    SET "lookup_key" = "project_id"::text || ':' || "configuration"::text || ':' || "region";

    DROP TYPE IF EXISTS "public"."enum_project_prices_region";
    CREATE TYPE "public"."enum_project_prices_region" AS ENUM('cashless-msk', 'cashless-nn', 'cash-nn', 'cash-msk', 'cashless-dealer', 'cash-dealer');
    ALTER TABLE "project_prices" ALTER COLUMN "region" TYPE "public"."enum_project_prices_region" USING "region"::"public"."enum_project_prices_region";
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "project_prices" ALTER COLUMN "region" TYPE text USING "region"::text;

    UPDATE "project_prices" SET "region" = CASE "region"
      WHEN 'cashless-nn' THEN 'nn'
      WHEN 'cash-nn' THEN 'special'
      WHEN 'cashless-msk' THEN 'msk'
      WHEN 'cash-msk' THEN 'special-msk'
      WHEN 'cashless-dealer' THEN 'dealer'
      WHEN 'cash-dealer' THEN 'special-dealer'
      ELSE "region"
    END;

    UPDATE "project_prices"
    SET "lookup_key" = "project_id"::text || ':' || "configuration"::text || ':' || "region";

    DROP TYPE IF EXISTS "public"."enum_project_prices_region";
    CREATE TYPE "public"."enum_project_prices_region" AS ENUM('msk', 'nn', 'special', 'special-msk', 'dealer', 'special-dealer');
    ALTER TABLE "project_prices" ALTER COLUMN "region" TYPE "public"."enum_project_prices_region" USING "region"::"public"."enum_project_prices_region";
  `)
}
