import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// Payload truncates long constraint names; rename only when the old table existed.
const suffixes = ['inc', 'gift', 'dtl', 'dtl_itm', 'grp', 'grp_itm'] as const
const renames: [string, string][] = [
  ['p_start', 'p_low'], ['p_standard', 'p_middle'], ['p_project', 'p_high'],
  ['m_standard', 'm_low'], ['m_project', 'm_middle'], ['m_turnkey', 'm_high'],
  ['f_start', 'f_low'], ['f_standard', 'f_middle'], ['f_project', 'f_high'],
]

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "project_prices" ALTER COLUMN "configuration" TYPE text USING "configuration"::text;
    ALTER TABLE "projects_configurations" ALTER COLUMN "key" TYPE text USING "key"::text;
    ALTER TABLE "_projects_v_version_configurations" ALTER COLUMN "key" TYPE text USING "key"::text;

    UPDATE "project_prices" AS price
    SET
      "configuration" = CASE
        WHEN project."technology_badge"::text ILIKE '%модул%' THEN CASE price."configuration"
          WHEN 'start' THEN 'kit'
          WHEN 'standard' THEN 'low'
          WHEN 'project' THEN 'middle'
          WHEN 'turnkey' THEN 'high'
          ELSE price."configuration"
        END
        WHEN price."configuration" = 'start' AND price."region"::text IN ('dealer', 'special-dealer', 'cashless-dealer', 'cash-dealer') THEN 'kit'
        WHEN price."configuration" = 'start' THEN 'low'
        WHEN price."configuration" = 'standard' THEN 'middle'
        WHEN price."configuration" = 'project' THEN 'high'
        WHEN price."configuration" = 'turnkey' THEN 'high'
        ELSE price."configuration"
      END
    FROM "projects" AS project
    WHERE price."project_id" = project."id";

    UPDATE "project_prices"
    SET "lookup_key" = "project_id"::text || ':' || "configuration" || ':' || "region"::text;

    UPDATE "projects_configurations" AS row
    SET
      "key" = CASE
        WHEN project."technology_badge"::text ILIKE '%модул%' THEN CASE row."key"
          WHEN 'standard' THEN 'low'
          WHEN 'project' THEN 'middle'
          WHEN 'turnkey' THEN 'high'
          WHEN 'start' THEN 'kit'
          ELSE row."key"
        END
        WHEN row."key" = 'start' THEN 'low'
        WHEN row."key" = 'standard' THEN 'middle'
        WHEN row."key" = 'project' THEN 'high'
        WHEN row."key" = 'turnkey' THEN 'high'
        ELSE row."key"
      END,
      "name" = CASE
        WHEN project."technology_badge"::text ILIKE '%модул%' THEN CASE
          WHEN row."key" IN ('standard', 'low') OR (row."key" = 'start') THEN 'Стандартная'
          WHEN row."key" IN ('project', 'middle') THEN 'Проектная'
          WHEN row."key" IN ('turnkey', 'high') THEN 'Под ключ'
          ELSE row."name"
        END
        WHEN project."technology_badge"::text ILIKE 'каркасн%' THEN CASE
          WHEN row."key" IN ('start', 'low') THEN 'Стартовая'
          WHEN row."key" IN ('standard', 'middle') THEN 'Теплый контур'
          WHEN row."key" IN ('project', 'high') THEN 'Жилой дом'
          ELSE row."name"
        END
        ELSE CASE
          WHEN row."key" IN ('start', 'low') THEN 'Стартовая'
          WHEN row."key" IN ('standard', 'middle') THEN 'Стандартная'
          WHEN row."key" IN ('project', 'high') THEN 'Проектная'
          ELSE row."name"
        END
      END
    FROM "projects" AS project
    WHERE row."_parent_id" = project."id";

    UPDATE "_projects_v_version_configurations" AS row
    SET "key" = CASE
      WHEN version."version_technology_badge"::text ILIKE '%модул%' THEN CASE row."key"
        WHEN 'standard' THEN 'low'
        WHEN 'project' THEN 'middle'
        WHEN 'turnkey' THEN 'high'
        WHEN 'start' THEN 'kit'
        ELSE row."key"
      END
      WHEN row."key" = 'start' THEN 'low'
      WHEN row."key" = 'standard' THEN 'middle'
      WHEN row."key" = 'project' THEN 'high'
      WHEN row."key" = 'turnkey' THEN 'high'
      ELSE row."key"
    END
    FROM "_projects_v" AS version
    WHERE row."_parent_id" = version."id";

    DROP TYPE IF EXISTS "public"."enum_project_prices_configuration";
    CREATE TYPE "public"."enum_project_prices_configuration" AS ENUM('kit', 'low', 'middle', 'high');
    ALTER TABLE "project_prices" ALTER COLUMN "configuration" TYPE "public"."enum_project_prices_configuration" USING "configuration"::"public"."enum_project_prices_configuration";

    DROP TYPE IF EXISTS "public"."enum_projects_configurations_key";
    CREATE TYPE "public"."enum_projects_configurations_key" AS ENUM('kit', 'low', 'middle', 'high');
    ALTER TABLE "projects_configurations" ALTER COLUMN "key" TYPE "public"."enum_projects_configurations_key" USING "key"::"public"."enum_projects_configurations_key";

    DROP TYPE IF EXISTS "public"."enum__projects_v_version_configurations_key";
    CREATE TYPE "public"."enum__projects_v_version_configurations_key" AS ENUM('kit', 'low', 'middle', 'high');
    ALTER TABLE "_projects_v_version_configurations" ALTER COLUMN "key" TYPE "public"."enum__projects_v_version_configurations_key" USING "key"::"public"."enum__projects_v_version_configurations_key";
  `)

  // Rename shared configuration template columns on blocks.
  await db.execute(sql`
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_panel_start_lead" TO "configuration_templates_panel_low_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_panel_standard_lead" TO "configuration_templates_panel_middle_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_panel_project_lead" TO "configuration_templates_panel_high_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_modular_standard_lead" TO "configuration_templates_modular_low_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_modular_project_lead" TO "configuration_templates_modular_middle_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_modular_turnkey_lead" TO "configuration_templates_modular_high_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_start_lead" TO "configuration_templates_frame_low_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_start_includes_title" TO "configuration_templates_frame_low_includes_title";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_standard_lead" TO "configuration_templates_frame_middle_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_standard_includes_title" TO "configuration_templates_frame_middle_includes_title";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_project_lead" TO "configuration_templates_frame_high_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_project_includes_title" TO "configuration_templates_frame_high_includes_title";

    UPDATE "blocks"
    SET
      "configuration_templates_frame_middle_lead" = COALESCE("configuration_templates_frame_middle_lead", 'Готовый снаружи, ваш замысел внутри.'),
      "configuration_templates_frame_middle_includes_title" = 'Дополнительно к стартовой комплектации:',
      "configuration_templates_frame_high_lead" = COALESCE("configuration_templates_frame_high_lead", 'Готовый дом с внутренней отделкой.'),
      "configuration_templates_frame_high_includes_title" = 'Дополнительно к тёплому контуру:';
  `)

  for (const [fromKey, toKey] of renames) {
    for (const suffix of suffixes) {
      await db.execute(sql`
        DO $$ BEGIN
          IF to_regclass('public.cfg_${sql.raw(fromKey)}_${sql.raw(suffix)}') IS NOT NULL AND to_regclass('public.cfg_${sql.raw(toKey)}_${sql.raw(suffix)}') IS NULL THEN
            EXECUTE 'ALTER TABLE public.cfg_${sql.raw(fromKey)}_${sql.raw(suffix)} RENAME TO cfg_${sql.raw(toKey)}_${sql.raw(suffix)}';
          END IF;
        END $$;
      `)
    }
  }

  // Mortgage calculator parameter on existing pages.
  await db.execute(sql`
    UPDATE "pages_layout"
    SET "parameters" = replace("parameters"::text, 'configurations.standard.price', 'configurations.middle.price')::jsonb
    WHERE "parameters"::text LIKE '%configurations.standard.price%';
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "project_prices" ALTER COLUMN "configuration" TYPE text USING "configuration"::text;
    ALTER TABLE "projects_configurations" ALTER COLUMN "key" TYPE text USING "key"::text;
    ALTER TABLE "_projects_v_version_configurations" ALTER COLUMN "key" TYPE text USING "key"::text;

    UPDATE "project_prices" AS price
    SET "configuration" = CASE
      WHEN project."technology_badge"::text ILIKE '%модул%' THEN CASE price."configuration"
        WHEN 'kit' THEN 'start'
        WHEN 'low' THEN 'standard'
        WHEN 'middle' THEN 'project'
        WHEN 'high' THEN 'turnkey'
        ELSE price."configuration"
      END
      WHEN price."configuration" = 'kit' THEN 'start'
      WHEN price."configuration" = 'low' THEN 'start'
      WHEN price."configuration" = 'middle' THEN 'standard'
      WHEN price."configuration" = 'high' THEN 'project'
      ELSE price."configuration"
    END
    FROM "projects" AS project
    WHERE price."project_id" = project."id";

    UPDATE "project_prices"
    SET "lookup_key" = "project_id"::text || ':' || "configuration" || ':' || "region"::text;

    UPDATE "projects_configurations" AS row
    SET "key" = CASE
      WHEN project."technology_badge"::text ILIKE '%модул%' THEN CASE row."key"
        WHEN 'low' THEN 'standard'
        WHEN 'middle' THEN 'project'
        WHEN 'high' THEN 'turnkey'
        WHEN 'kit' THEN 'start'
        ELSE row."key"
      END
      WHEN row."key" = 'kit' THEN 'start'
      WHEN row."key" = 'low' THEN 'start'
      WHEN row."key" = 'middle' THEN 'standard'
      WHEN row."key" = 'high' THEN 'project'
      ELSE row."key"
    END
    FROM "projects" AS project
    WHERE row."_parent_id" = project."id";

    UPDATE "_projects_v_version_configurations" AS row
    SET "key" = CASE
      WHEN version."version_technology_badge"::text ILIKE '%модул%' THEN CASE row."key"
        WHEN 'low' THEN 'standard'
        WHEN 'middle' THEN 'project'
        WHEN 'high' THEN 'turnkey'
        WHEN 'kit' THEN 'start'
        ELSE row."key"
      END
      WHEN row."key" IN ('kit', 'low') THEN 'start'
      WHEN row."key" = 'middle' THEN 'standard'
      WHEN row."key" = 'high' THEN 'project'
      ELSE row."key"
    END
    FROM "_projects_v" AS version
    WHERE row."_parent_id" = version."id";

    DROP TYPE IF EXISTS "public"."enum_project_prices_configuration";
    CREATE TYPE "public"."enum_project_prices_configuration" AS ENUM('start', 'standard', 'project', 'turnkey');
    ALTER TABLE "project_prices" ALTER COLUMN "configuration" TYPE "public"."enum_project_prices_configuration" USING "configuration"::"public"."enum_project_prices_configuration";

    DROP TYPE IF EXISTS "public"."enum_projects_configurations_key";
    CREATE TYPE "public"."enum_projects_configurations_key" AS ENUM('start', 'standard', 'project', 'turnkey');
    ALTER TABLE "projects_configurations" ALTER COLUMN "key" TYPE "public"."enum_projects_configurations_key" USING "key"::"public"."enum_projects_configurations_key";

    DROP TYPE IF EXISTS "public"."enum__projects_v_version_configurations_key";
    CREATE TYPE "public"."enum__projects_v_version_configurations_key" AS ENUM('start', 'standard', 'project', 'turnkey');
    ALTER TABLE "_projects_v_version_configurations" ALTER COLUMN "key" TYPE "public"."enum__projects_v_version_configurations_key" USING "key"::"public"."enum__projects_v_version_configurations_key";

    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_panel_low_lead" TO "configuration_templates_panel_start_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_panel_middle_lead" TO "configuration_templates_panel_standard_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_panel_high_lead" TO "configuration_templates_panel_project_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_modular_low_lead" TO "configuration_templates_modular_standard_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_modular_middle_lead" TO "configuration_templates_modular_project_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_modular_high_lead" TO "configuration_templates_modular_turnkey_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_low_lead" TO "configuration_templates_frame_start_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_low_includes_title" TO "configuration_templates_frame_start_includes_title";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_middle_lead" TO "configuration_templates_frame_standard_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_middle_includes_title" TO "configuration_templates_frame_standard_includes_title";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_high_lead" TO "configuration_templates_frame_project_lead";
    ALTER TABLE "blocks" RENAME COLUMN "configuration_templates_frame_high_includes_title" TO "configuration_templates_frame_project_includes_title";
  `)

  for (const [fromKey, toKey] of renames) {
    for (const suffix of suffixes) {
      await db.execute(sql`
        DO $$ BEGIN
          IF to_regclass('public.cfg_${sql.raw(toKey)}_${sql.raw(suffix)}') IS NOT NULL AND to_regclass('public.cfg_${sql.raw(fromKey)}_${sql.raw(suffix)}') IS NULL THEN
            EXECUTE 'ALTER TABLE public.cfg_${sql.raw(toKey)}_${sql.raw(suffix)} RENAME TO cfg_${sql.raw(fromKey)}_${sql.raw(suffix)}';
          END IF;
        END $$;
      `)
    }
  }

  await db.execute(sql`
    UPDATE "pages_layout"
    SET "parameters" = replace("parameters"::text, 'configurations.middle.price', 'configurations.standard.price')::jsonb
    WHERE "parameters"::text LIKE '%configurations.middle.price%';
  `)
}
