import 'server-only'
import { cache } from 'react'
import { connection } from 'next/server'
import type { CmsTag } from './cms/tags'
import { cmsReadTimeout } from './cms/budget'
import { readSnapshot } from './cms/snapshot'
import { draftPreviewQuery, withDraftQuery } from './cms/draft-preview'
import { CMSUnavailableError, fetchCMS } from '../server/cms-request'

const fallbackDate = '14 ноября'
export type OpenDayEvent = {
  title: string; slug: string; startsAt: string; endsAt: string; timezone?: string; status: string; registrationEnabled: boolean
  description?: string; programme?: { time?: string; title: string; description?: string }[]
  address?: string; landmark?: string; latitude?: number; longitude?: number; markerLabel?: string; routeUrl?: string; phone?: string
}
export const openDayEvent = cache(async (): Promise<OpenDayEvent | null> => {
  await connection()
  if (!process.env.CMS_SITE_API_KEY) return null
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  return readSnapshot('events', 'factory-open-day', async () => {
    const response = await fetchCMS(`${origin}/api/automation/event?slug=factory-open-day`, { headers: { Authorization: `Bearer ${process.env.CMS_SITE_API_KEY}` }, next: { revalidate: 30, tags: ['events'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout('events', 3000)) })
    if (!response.ok) throw new CMSUnavailableError('events', 'http', response.status)
    return await response.json() as OpenDayEvent
  }, () => null)
})

// Дата мероприятия задаётся в CMS, в блоке «День открытых дверей: первый экран».
export const openDayDate = cache(async (): Promise<string> => {
  await connection()
  const event = await openDayEvent()
  if (event) return new Date(event.startsAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: event.timezone || 'Europe/Moscow' })
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return fallbackDate
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  const draft = await draftPreviewQuery()
  const read = async () => {
    const response = await fetchCMS(withDraftQuery(`${origin}/api/blocks/content?key=FactoryOpenDayHero`, draft), { headers: { Authorization: `Bearer ${key}` }, ...(draft ? { cache: 'no-store' as const } : { next: { revalidate: 30, tags: ['blocks'] satisfies CmsTag[] } }), signal: AbortSignal.timeout(cmsReadTimeout('content', 3000)) })
    if (!response.ok) throw new CMSUnavailableError('content', 'http', response.status)
    const data = await response.json()
    const part = Array.isArray(data.parts) ? data.parts.find((item: { key?: string }) => item.key === 'openDay.date') : null
    const text = part && typeof part.text === 'string' ? part.text.trim() : ''
    return text || fallbackDate
  }
  return draft ? read().catch(() => fallbackDate) : readSnapshot('content', 'FactoryOpenDayHero', read, () => fallbackDate)
})
