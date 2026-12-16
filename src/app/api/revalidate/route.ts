import { timingSafeEqual } from 'node:crypto'
import { revalidateTag } from 'next/cache'
import { isCmsTag, type CmsTag } from '../../../lib/cms/tags'

const MAX_TAGS = 30

function authorized(request: Request) {
  const secret = process.env.CMS_REVALIDATE_SECRET
  if (!secret) return false
  const expected = Buffer.from(`Bearer ${secret}`)
  const actual = Buffer.from(request.headers.get('authorization') ?? '')
  // timingSafeEqual throws on length mismatch, so the length is checked first.
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

async function validTags(request: Request): Promise<CmsTag[] | null> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return null
  }
  const raw = (body as { tags?: unknown } | null)?.tags
  if (!Array.isArray(raw) || raw.length > MAX_TAGS || !raw.every(tag => typeof tag === 'string')) return null
  const tags = (raw as string[]).filter(isCmsTag)
  return tags.length ? tags : null
}

export const GET = methodNotAllowed

function methodNotAllowed() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } })
}

export async function POST(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 401 })
  const tags = await validTags(request)
  if (!tags) return new Response(null, { status: 400 })
  for (const tag of tags) revalidateTag(tag, { expire: 0 })
  console.info('[cms-revalidate]', tags.join(','))
  return Response.json({ revalidated: tags }, { status: 202, headers: { 'Cache-Control': 'no-store' } })
}
