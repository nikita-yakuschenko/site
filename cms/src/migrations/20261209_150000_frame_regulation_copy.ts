import { randomUUID } from 'node:crypto'
import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'
import { defaultConfigurationTemplates } from '../../../src/lib/catalog/configuration-content'

// Обновляет leads / includes / details шаблонов КД в БД по актуальному FRAME_TIERS.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_low_lead" SET DEFAULT 'Основа для дальнейшего обустройства дома.';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_low_includes_title" SET DEFAULT 'Всё необходимое для начала:';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_middle_lead" SET DEFAULT 'Готовый снаружи, ваш замысел внутри.';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_middle_includes_title" SET DEFAULT 'Дополнительно к стартовой комплектации:';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_high_lead" SET DEFAULT 'Готовый дом с внутренней отделкой.';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_high_includes_title" SET DEFAULT 'Дополнительно к тёплому контуру:';

    UPDATE "blocks"
    SET
      "configuration_templates_frame_low_lead" = 'Основа для дальнейшего обустройства дома.',
      "configuration_templates_frame_low_includes_title" = 'Всё необходимое для начала:',
      "configuration_templates_frame_middle_lead" = 'Готовый снаружи, ваш замысел внутри.',
      "configuration_templates_frame_middle_includes_title" = 'Дополнительно к стартовой комплектации:',
      "configuration_templates_frame_high_lead" = 'Готовый дом с внутренней отделкой.',
      "configuration_templates_frame_high_includes_title" = 'Дополнительно к тёплому контуру:'
    WHERE "key" = 'ProjectConfig';
  `)

  const blocks = await db.execute(sql`SELECT id FROM blocks WHERE key = 'ProjectConfig'`)
  const frame = defaultConfigurationTemplates().frame!
  const textRows = async (table: string, parent: number | string, rows: { text: string }[] = []) => {
    for (const [index, row] of rows.entries()) {
      await db.execute(sql`INSERT INTO ${sql.identifier(table)} ("_order", "_parent_id", "id", "text") VALUES (${index + 1}, ${parent}, ${randomUUID()}, ${row.text})`)
    }
  }

  for (const block of blocks.rows as { id: number }[]) {
    for (const key of ['low', 'middle', 'high'] as const) {
      const tier = frame[key]
      if (!tier) continue
      const prefix = `cfg_f_${key}`
      await db.execute(sql`DELETE FROM ${sql.identifier(`${prefix}_grp_itm`)} WHERE "_parent_id" IN (SELECT id FROM ${sql.identifier(`${prefix}_grp`)} WHERE "_parent_id" IN (SELECT id FROM ${sql.identifier(`${prefix}_dtl`)} WHERE "_parent_id" = ${block.id}))`)
      await db.execute(sql`DELETE FROM ${sql.identifier(`${prefix}_grp`)} WHERE "_parent_id" IN (SELECT id FROM ${sql.identifier(`${prefix}_dtl`)} WHERE "_parent_id" = ${block.id})`)
      await db.execute(sql`DELETE FROM ${sql.identifier(`${prefix}_dtl_itm`)} WHERE "_parent_id" IN (SELECT id FROM ${sql.identifier(`${prefix}_dtl`)} WHERE "_parent_id" = ${block.id})`)
      await db.execute(sql`DELETE FROM ${sql.identifier(`${prefix}_dtl`)} WHERE "_parent_id" = ${block.id}`)
      await db.execute(sql`DELETE FROM ${sql.identifier(`${prefix}_inc`)} WHERE "_parent_id" = ${block.id}`)
      await db.execute(sql`DELETE FROM ${sql.identifier(`${prefix}_gift`)} WHERE "_parent_id" = ${block.id}`)

      await textRows(`${prefix}_inc`, block.id, tier.includes)
      await textRows(`${prefix}_gift`, block.id, tier.gifts)
      for (const [index, detail] of (tier.details || []).entries()) {
        const id = randomUUID()
        await db.execute(sql`INSERT INTO ${sql.identifier(`${prefix}_dtl`)} ("_order", "_parent_id", "id", "title", "lead") VALUES (${index + 1}, ${block.id}, ${id}, ${detail.title}, ${detail.lead ?? null})`)
        await textRows(`${prefix}_dtl_itm`, id, detail.items)
        for (const [groupIndex, group] of (detail.groups || []).entries()) {
          const groupID = randomUUID()
          await db.execute(sql`INSERT INTO ${sql.identifier(`${prefix}_grp`)} ("_order", "_parent_id", "id", "title") VALUES (${groupIndex + 1}, ${id}, ${groupID}, ${group.title})`)
          await textRows(`${prefix}_grp_itm`, groupID, group.items)
        }
      }
    }
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_low_lead" SET DEFAULT 'Заводская точность, свобода дальнейших решений.';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_low_includes_title" SET DEFAULT 'Всё необходимое для начала:';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_middle_lead" SET DEFAULT 'Готовый снаружи, ваш замысел внутри.';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_middle_includes_title" SET DEFAULT 'Дополнительно к Стартовой комплектации вы получаете:';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_high_lead" SET DEFAULT 'Архитектура дома раскрыта в деталях.';
    ALTER TABLE "blocks" ALTER COLUMN "configuration_templates_frame_high_includes_title" SET DEFAULT 'Дополнительно к Стандартной комплектации вы получаете:';
  `)
}
