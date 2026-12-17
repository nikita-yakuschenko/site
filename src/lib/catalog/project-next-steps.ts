import 'server-only'
import { cache } from 'react'
import { defaultNextStepsSettings, isNextStepsSettings } from './project-next-steps-data'
import { cmsReadTimeout } from '../cms/budget'
import type { CmsTag } from '../cms/tags'
import { readSnapshot } from '../cms/snapshot'
import { CMSUnavailableError, fetchCMS } from '../../server/cms-request'

export const resolveProjectNextSteps = cache(async (slug: string) => {
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return defaultNextStepsSettings
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  return readSnapshot('next-steps', slug, async () => {
    const response = await fetchCMS(`${origin}/api/projects/next-steps?slug=${encodeURIComponent(slug)}`, { headers: { Authorization: `Bearer ${key}` }, next: { revalidate: 30, tags: ['projects'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout('next-steps', 2500)) })
    if (!response.ok) throw new CMSUnavailableError('next-steps', 'http', response.status)
    const data = await response.json()
    if (!isNextStepsSettings(data.settings)) throw new CMSUnavailableError('next-steps', 'invalid-response', response.status)
    return data.settings
  }, () => defaultNextStepsSettings)
})
