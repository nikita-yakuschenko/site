/**
 * Links project about/floorPlan images to media rows. Dry run unless --apply.
 *
 * Resolved values get `image_media_id` and lose the legacy text URL; unresolved
 * values stay untouched and go to the leftovers report. Safe to run repeatedly.
 */
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

if (existsSync('.env')) process.loadEnvFile('.env')
process.env.PAYLOAD_DB_PUSH = 'false'
process.env.CMS_SEED = '0'
process.env.CMS_MAINTENANCE = '1'

const apply = process.argv.includes('--apply')
// One-off notes for leftovers that are not a data problem, e.g. a file deleted
// from the production media library: a JSON object of file name -> note.
const notesArgument = process.argv.find(value => value.startsWith('--notes='))?.slice('--notes='.length)
const notes = new Map<string, string>(notesArgument ? Object.entries(JSON.parse(await readFile(path.resolve(notesArgument), 'utf8')) as Record<string, string>) : [])
const leftoversArgument = process.argv.find(value => value.startsWith('--leftovers='))?.slice('--leftovers='.length)
// The report is a work artifact: it stays outside the repository.
if (!leftoversArgument) throw new Error('Укажите --leftovers=<путь к отчёту.json>')
const leftoversPath = path.resolve(leftoversArgument)

const { getPayload } = await import('payload')
const { sql } = await import('@payloadcms/db-postgres')
const { default: config } = await import('../src/payload.config')
const { buildMediaFileIndex, fileNameFromValue, resolveMediaFileId } = await import('../src/config/project-media-links')

const payload = await getPayload({ config })
type DB = { execute: (query: ReturnType<typeof sql>) => Promise<{ rows: Record<string, unknown>[] }> }
const adapter = payload.db as unknown as { sessions: Record<string, { db: DB }> }

const targets = [
  { table: 'projects_about', versionTable: '_projects_v_version_about', parent: 'projects', versionParent: '_projects_v', slug: 'slug', versionSlug: 'version_slug', field: 'about[].image' },
  { table: 'projects_floor_plans', versionTable: '_projects_v_version_floor_plans', parent: 'projects', versionParent: '_projects_v', slug: 'slug', versionSlug: 'version_slug', field: 'floorPlans[].image' },
] as const

const transactionID = await payload.db.beginTransaction()
if (!transactionID) throw new Error('Не удалось начать транзакцию')
const db = adapter.sessions[String(transactionID)].db

type Leftover = { project: string; field: string; value: string; table: string; note?: string }

try {
  const columns = await db.execute(sql`SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'image_media_id'
    AND table_name IN ('projects_about', 'projects_floor_plans', '_projects_v_version_about', '_projects_v_version_floor_plans')`)
  if (columns.rows.length !== 4) throw new Error('Сначала примените миграцию 20261217_120000_project_media_links')

  const media = await db.execute(sql`SELECT id, filename, url FROM media ORDER BY id`)
  const index = buildMediaFileIndex(media.rows as { id: number; filename: string | null; url: string | null }[])

  const leftovers: Leftover[] = []
  const linked: Record<string, number> = {}
  for (const target of targets) {
    let count = 0
    for (const group of [
      { table: target.table, parent: target.parent, slug: target.slug },
      { table: target.versionTable, parent: target.versionParent, slug: target.versionSlug },
    ]) {
      const result = await db.execute(sql.raw(`SELECT row.id, row.image, parent."${group.slug}" AS slug
        FROM "${group.table}" row JOIN "${group.parent}" parent ON parent.id = row."_parent_id"
        WHERE row.image IS NOT NULL AND row.image <> '' ORDER BY parent.id, row."_order"`))
      for (const row of result.rows as { id: number | string; image: string; slug: string | null }[]) {
        const mediaId = resolveMediaFileId(row.image, index)
        if (!mediaId) {
          const note = notes.get(fileNameFromValue(row.image) || '')
          leftovers.push({ project: row.slug || String(row.id), field: target.field, value: row.image, table: group.table, ...(note ? { note } : {}) })
          continue
        }
        count += 1
        if (apply) await db.execute(sql`UPDATE ${sql.raw(`"${group.table}"`)} SET image_media_id = ${mediaId}, image = NULL WHERE id = ${String(row.id)}`)
      }
    }
    linked[target.field] = count
  }

  const remaining = await db.execute(sql`
    SELECT
      (SELECT count(*) FROM "projects_about" WHERE image IS NOT NULL AND image <> '') AS about,
      (SELECT count(*) FROM "projects_floor_plans" WHERE image IS NOT NULL AND image <> '') AS floor_plans,
      (SELECT count(*) FROM "_projects_v_version_about" WHERE image IS NOT NULL AND image <> '') AS version_about,
      (SELECT count(*) FROM "_projects_v_version_floor_plans" WHERE image IS NOT NULL AND image <> '') AS version_floor_plans`)

  await writeFile(leftoversPath, JSON.stringify({ generatedAt: new Date().toISOString(), applied: apply, linked, remaining: remaining.rows[0], leftovers }, null, 2))
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', linked, remaining: remaining.rows[0], leftovers: leftovers.length, leftoversPath }))
  if (apply) await payload.db.commitTransaction(transactionID)
  else await payload.db.rollbackTransaction(transactionID)
} catch (error) {
  await payload.db.rollbackTransaction(transactionID)
  throw error
} finally {
  await payload.destroy().catch(() => undefined)
}
process.exit(0)
