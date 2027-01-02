import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { getPayload } from 'payload'
import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'
import { up as refreshFrameCopy } from '../../src/migrations/20261209_150000_frame_regulation_copy'
import { loadPayloadConfig } from './payload-config'

const enabled = process.env.CMS_FRAME_CONFIG_TEST_DATABASE === 'true'
// Load Payload before the test runner starts waiting on the test callback.
const config = enabled ? await loadPayloadConfig() : undefined

test('frame copy refresh preserves every panel/modular row and only rewrites the frame group', { skip: !enabled, timeout: 120000 }, async () => {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname))
  process.env.CMS_MAINTENANCE = '1'
  assert.ok(config)
  const p = await getPayload({ config }), rollback = new Error('Rollback isolated migration test')
  const adapter = p.db as unknown as { drizzle: { transaction: (run: (db: MigrateUpArgs['db']) => Promise<void>) => Promise<void> } }
  try {
    await assert.rejects(adapter.drizzle.transaction(async db => {
      let row = (await db.execute(sql`SELECT id FROM blocks WHERE key='ProjectConfig'`)).rows[0] as { id: number } | undefined
      if (!row) row = (await db.execute(sql`INSERT INTO blocks(title,key,source) VALUES('Комплектации','ProjectConfig','src/components/project-config.tsx') RETURNING id`)).rows[0] as { id: number }
      for (const table of ['cfg_p_low_inc', 'cfg_m_low_inc']) {
        await db.execute(sql`INSERT INTO ${sql.identifier(table)} ("_order", "_parent_id", id, text) VALUES(987,${row.id},${randomUUID()},'Существующий состав — сохранить')`)
      }
      const snapshot = async () => {
        const tables = (await db.execute(sql`SELECT tablename FROM pg_tables WHERE schemaname='public' AND (tablename LIKE 'cfg_p_%' OR tablename LIKE 'cfg_m_%') ORDER BY tablename`)).rows as { tablename: string }[]
        const values: Record<string, unknown> = {}
        for (const table of tables) values[table.tablename] = (await db.execute(sql`SELECT * FROM ${sql.identifier(table.tablename)} ORDER BY id`)).rows
        values.leads = (await db.execute(sql`
          SELECT
            configuration_templates_panel_low_lead,
            configuration_templates_panel_middle_lead,
            configuration_templates_panel_high_lead,
            configuration_templates_modular_low_lead,
            configuration_templates_modular_middle_lead,
            configuration_templates_modular_high_lead
          FROM blocks ORDER BY id
        `)).rows
        return values
      }
      const before = await snapshot()
      await refreshFrameCopy({ db, payload: p, req: undefined as never })
      assert.deepEqual(await snapshot(), before)
      assert.equal((await db.execute(sql`SELECT text FROM cfg_f_low_inc WHERE "_parent_id"=${row.id} ORDER BY "_order"`)).rows[0].text, 'Силовой (несущий) каркас')
      assert.equal((await db.execute(sql`SELECT count(*)::integer AS count FROM cfg_f_middle_inc WHERE "_parent_id"=${row.id}`)).rows[0].count, 5)
      assert.equal((await db.execute(sql`SELECT count(*)::integer AS count FROM cfg_f_high_gift WHERE "_parent_id"=${row.id}`)).rows[0].count, 0)
      assert.equal((await db.execute(sql`SELECT configuration_templates_frame_high_lead FROM blocks WHERE id=${row.id}`)).rows[0].configuration_templates_frame_high_lead, 'Готовый дом с внутренней отделкой.')
      throw rollback
    }), error => error === rollback)
  } finally {
    // Не вызывать pool.end(): зависает на занятых клиентах; CI закрывает процесс через --test-force-exit.
    await p.destroy().catch(() => undefined)
  }
})
