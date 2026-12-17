import 'server-only'
import { isPlanVariants } from './project-plans-data'
import type { PlanVariant } from './types'
import { cmsReadTimeout } from '../cms/budget'
import type { CmsTag } from '../cms/tags'
import { readSnapshot } from '../cms/snapshot'
import { CMSUnavailableError, fetchCMS } from '../../server/cms-request'
export async function resolveProjectPlans(slug: string): Promise<PlanVariant[] | null> {
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return null
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  return readSnapshot('plans', slug, async () => {
    const response = await fetchCMS(`${origin}/api/projects/plans?slug=${encodeURIComponent(slug)}`, { headers: { Authorization: `Bearer ${key}` }, next: { revalidate: 30, tags: ['projects'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout('plans', 2500)) })
    if (!response.ok) throw new CMSUnavailableError('plans', 'http', response.status)
    const { variants } = await response.json()
    if (!isPlanVariants(variants)) throw new CMSUnavailableError('plans', 'invalid-response', response.status)
    return variants
  }, () => null)
}
