'use server'

import { randomUUID } from 'node:crypto'
import { cookies } from 'next/headers'
import { cmsReadTimeout } from '../../lib/cms/budget'
import { isCMSUnavailable, recordCMSFailure } from '../../server/cms-request'
import { getJournalPost } from './archive'

const voterCookie = 'avgst_journal_voter'
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const voterPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const maxSlugs = 24

type Counts = { likes: number; shares: number; liked: boolean }

function cmsURL(path: string) {
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  return `${origin}${path}`
}

function voterKey(value: string | undefined) {
  return value && voterPattern.test(value) ? `v:${value}` : ''
}

function counts(value: unknown): Counts {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return { likes: Math.max(0, Number(data.likes) || 0), shares: Math.max(0, Number(data.shares) || 0), liked: data.liked === true }
}

function reportReadFailure(error: unknown) {
  if (isCMSUnavailable(error) && error.reason === 'budget') recordCMSFailure('reactions', 'budget')
}

export async function getJournalReactionTotals(slugs: string[]) {
  const wanted = [...new Set(slugs.filter(slug => slugPattern.test(slug)))].slice(0, maxSlugs)
  const result: Record<string, { likes: number; shares: number }> = Object.create(null)
  if (!wanted.length) return result
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return result
  try {
    const response = await fetch(cmsURL(`/api/journal-reactions/reactions?slugs=${wanted.join(',')}`), {
      headers: { Authorization: `Bearer ${key}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(cmsReadTimeout('reactions', 2500)),
    })
    if (!response.ok) return result
    const data = await response.json() as { items?: Record<string, unknown> }
    for (const slug of wanted) {
      const item = counts(data.items?.[slug])
      result[slug] = { likes: item.likes, shares: item.shares }
    }
    return result
  } catch (error) {
    reportReadFailure(error)
    return result
  }
}

export async function getJournalReactions(slug: string) {
  const empty: Counts = { likes: 0, shares: 0, liked: false }
  if (!slugPattern.test(slug) || !getJournalPost(slug)) return empty
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return empty
  const jar = await cookies()
  const voter = voterKey(jar.get(voterCookie)?.value)
  try {
    const query = new URLSearchParams({ slug })
    if (voter) query.set('key', voter)
    const response = await fetch(cmsURL(`/api/journal-reactions/reactions?${query}`), {
      headers: { Authorization: `Bearer ${key}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(cmsReadTimeout('reactions', 2500)),
    })
    if (!response.ok) return empty
    return counts(await response.json())
  } catch (error) {
    reportReadFailure(error)
    return empty
  }
}

export async function recordJournalReaction(slug: string, action: 'like' | 'unlike' | 'share') {
  if (!slugPattern.test(slug) || !getJournalPost(slug) || !['like', 'unlike', 'share'].includes(action)) return null
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return null
  const jar = await cookies()
  let voter = jar.get(voterCookie)?.value
  if (!voter && action === 'like') {
    voter = randomUUID()
    jar.set(voterCookie, voter, { httpOnly: true, sameSite: 'lax', path: '/journal', maxAge: 31_536_000 })
  }
  const visitor = voterKey(voter)
  try {
    const response = await fetch(cmsURL('/api/journal-reactions/reactions'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, action, ...(visitor ? { key: visitor } : {}) }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return null
    return counts(await response.json())
  } catch {
    return null
  }
}
