import 'server-only'
import { cache } from 'react'
import { isHeroImage } from './project-hero-data'
import { cmsReadTimeout } from '../cms/budget'
import type { CmsTag } from '../cms/tags'
import { readSnapshot } from '../cms/snapshot'
import { CMSUnavailableError, fetchCMS } from '../../server/cms-request'

const resolveProjectGallery = cache(async (slug: string, gallery: 'exteriors' | 'interiors') => {
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return null
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  return readSnapshot(gallery, slug, async () => {
    const response = await fetchCMS(`${origin}/api/projects/${gallery}?slug=${encodeURIComponent(slug)}`, { headers: { Authorization: `Bearer ${key}` }, next: { revalidate: 30, tags: ['projects'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout(gallery, 2500)) })
    if (!response.ok) throw new CMSUnavailableError(gallery, 'http', response.status)
    const data = await response.json()
    if (!Array.isArray(data.images) || !data.images.every(isHeroImage)) throw new CMSUnavailableError(gallery, 'invalid-response', response.status)
    return data.images as string[]
  }, () => null)
})

export const resolveProjectExteriors = (slug: string) => resolveProjectGallery(slug, 'exteriors')
export const resolveProjectInteriors = (slug: string) => resolveProjectGallery(slug, 'interiors')
