import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import type { ContentRecord } from './react-content'
import { readCMSJSON } from './request'
import { cmsReadTimeout } from './budget'
import { readSnapshot } from './snapshot'
import { decodeObject } from '../../server/cms-request'
import type { CmsTag } from './tags'

export const readCMSContent = cache(async (pageRoute?: string): Promise<ContentRecord[]> => {
  const secret = process.env.CMS_SITE_API_KEY
  if (!secret) return []
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  const route = pageRoute || (await headers()).get('x-cms-page-route') || '/'
  // Copy per route is kept by route, so one page's saved blocks never fill another's.
  return readSnapshot('content', route, () => readCMSJSON('content', `${origin}/api/blocks/content?all=1&route=${encodeURIComponent(route)}`, { headers: { Authorization: `Bearer ${secret}` }, next: { revalidate: 30, tags: ['blocks'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout('content', 3000)) }, data => {
    const { blocks } = decodeObject(data)
    if (!Array.isArray(blocks)) throw new Error('Invalid CMS content')
    return blocks as ContentRecord[]
  }), () => [])
})
