import { sql } from '@payloadcms/db-postgres'
import type { Endpoint, PayloadRequest } from 'payload'
import { authorizeSiteRequest } from './project-hero-endpoint'

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
// Идентификатор визитёра сайта: случайный UUID из куки, ничего личного.
const voterPattern = /^v:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const noStore = { headers: { 'Cache-Control': 'no-store' } }
const maxSlugs = 24

type Counts = { likes: number; shares: number; liked: boolean }
type ReactionRow = { voters?: unknown; shares?: string | number | null }
type Adapter = { drizzle: { execute: (query: ReturnType<typeof sql>) => Promise<{ rows: ReactionRow[] }> } }

function votersOf(row: { voters?: unknown }) {
  return Array.isArray(row.voters) ? row.voters.filter((voter): voter is string => typeof voter === 'string') : []
}

// Лайки — это отметки визитёров: повторный клик не добавляет вторую, счётчик не расходится с отметками.
function countsOf(row: ReactionRow | undefined, key: string): Counts {
  const voters = votersOf(row ?? {})
  return { likes: voters.length, shares: Math.max(0, Number(row?.shares) || 0), liked: Boolean(key) && voters.includes(key) }
}

function visitorKey(value: string | null) {
  return value && voterPattern.test(value) ? value : ''
}

async function readCounts(req: PayloadRequest, slugs: string[], key: string) {
  const found: Record<string, Counts> = Object.create(null)
  if (!slugs.length) return found
  const result = await req.payload.find({
    collection: 'journal-reactions',
    where: { slug: { in: slugs } },
    limit: slugs.length,
    depth: 0,
    overrideAccess: true,
    req,
  })
  for (const doc of result.docs) found[doc.slug] = countsOf({ voters: doc.voters, shares: doc.shares }, key)
  return found
}

async function current(req: PayloadRequest, slug: string, key: string) {
  return (await readCounts(req, [slug], key))[slug] ?? countsOf(undefined, key)
}

export const journalReactionsReadEndpoint: Endpoint = {
  path: '/reactions',
  method: 'get',
  handler: async req => {
    const denied = authorizeSiteRequest(req)
    if (denied) return denied
    const params = new URL(req.url || '').searchParams
    const many = (params.get('slugs') || '').split(',').map(slug => slug.trim()).filter(Boolean)
    const single = params.get('slug') || ''
    const slugs = [...new Set((many.length ? many : [single]).filter(slug => slugPattern.test(slug)))].slice(0, maxSlugs)
    if (!slugs.length) return Response.json({ error: 'Некорректный адрес' }, { status: 400 })
    const key = visitorKey(params.get('key'))
    const found = await readCounts(req, slugs, key)
    // Карточки связанных статей просят набор сразу, страница статьи — одну.
    if (!many.length) return Response.json(found[slugs[0]] ?? countsOf(undefined, key), noStore)
    return Response.json({ items: Object.fromEntries(slugs.map(slug => [slug, found[slug] ?? countsOf(undefined, key)])) }, noStore)
  },
}

export const journalReactionsWriteEndpoint: Endpoint = {
  path: '/reactions',
  method: 'post',
  handler: async req => {
    const denied = authorizeSiteRequest(req)
    if (denied) return denied
    let body: { slug?: unknown; action?: unknown; key?: unknown }
    try { body = await req.json!() } catch { return Response.json({ error: 'Некорректные данные' }, { status: 400 }) }
    const slug = typeof body.slug === 'string' ? body.slug : ''
    const action = body.action
    const key = visitorKey(typeof body.key === 'string' ? body.key : '')
    if (!slugPattern.test(slug) || (action !== 'like' && action !== 'unlike' && action !== 'share') || (action !== 'share' && !key)) {
      return Response.json({ error: 'Некорректные данные' }, { status: 400 })
    }
    const db = req.payload.db as unknown as Adapter
    // Каждая запись — один оператор с условием в нём же, поэтому параллельные клики не теряют числа.
    if (action === 'share') {
      const result = await db.drizzle.execute(sql`
        INSERT INTO "journal_reactions" ("slug", "shares", "voters") VALUES (${slug}, 1, '[]'::jsonb)
        ON CONFLICT ("slug") DO UPDATE SET "shares" = COALESCE("journal_reactions"."shares", 0) + 1
        RETURNING "voters", "shares"
      `)
      return Response.json(countsOf(result.rows[0], key), noStore)
    }
    if (action === 'like') {
      const mark = JSON.stringify([key])
      const result = await db.drizzle.execute(sql`
        INSERT INTO "journal_reactions" ("slug", "shares", "voters") VALUES (${slug}, 0, ${mark}::jsonb)
        ON CONFLICT ("slug") DO UPDATE SET "voters" = COALESCE("journal_reactions"."voters", '[]'::jsonb) || ${mark}::jsonb
        WHERE NOT (COALESCE("journal_reactions"."voters", '[]'::jsonb) @> ${mark}::jsonb)
        RETURNING "voters", "shares"
      `)
      return Response.json(result.rows[0] ? countsOf(result.rows[0], key) : await current(req, slug, key), noStore)
    }
    const mark = JSON.stringify([key])
    const result = await db.drizzle.execute(sql`
      UPDATE "journal_reactions" SET "voters" = COALESCE("voters", '[]'::jsonb) - ${key}::text
      WHERE "slug" = ${slug} AND COALESCE("voters", '[]'::jsonb) @> ${mark}::jsonb
      RETURNING "voters", "shares"
    `)
    return Response.json(result.rows[0] ? countsOf(result.rows[0], key) : await current(req, slug, key), noStore)
  },
}

export const journalReactionsEndpoints = [journalReactionsReadEndpoint, journalReactionsWriteEndpoint]
