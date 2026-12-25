import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import type { ContentRecord } from './react-content'
import { readCMSJSON } from './request'
import { cmsReadTimeout } from './budget'
import { readSnapshot } from './snapshot'
import { decodeObject } from '../../server/cms-request'
import { draftPreviewQuery, withDraftQuery } from './draft-preview'
import type { CmsTag } from './tags'

export const readCMSContent = cache(async (pageRoute?: string): Promise<ContentRecord[]> => {
  const secret = process.env.CMS_SITE_API_KEY
  if (!secret) return []
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  const route = pageRoute || (await headers()).get('x-cms-page-route') || '/'
  const draft = await draftPreviewQuery()
  const decode = (data: unknown) => {
    const { blocks } = decodeObject(data)
    if (!Array.isArray(blocks)) throw new Error('Invalid CMS content')
    return blocks as ContentRecord[]
  }
  // Copy per route is kept by route, so one page's saved blocks never fill another's.
  // Черновик не кладётся ни в снимок, ни в кэш Next: сохранённая правка должна быть свежей.
  const read = () => readCMSJSON('content', withDraftQuery(`${origin}/api/blocks/content?all=1&route=${encodeURIComponent(route)}`, draft), { headers: { Authorization: `Bearer ${secret}` }, ...(draft ? { cache: 'no-store' as const } : { next: { revalidate: 30, tags: ['blocks'] satisfies CmsTag[] } }), signal: AbortSignal.timeout(cmsReadTimeout('content', 3000)) }, decode)
  return draft ? read().catch(() => []) : readSnapshot('content', route, read, () => [])
})
