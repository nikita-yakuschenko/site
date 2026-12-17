import 'server-only'
import { cache } from 'react'
import { isBuiltItem, type BuiltItem } from './project-built-data'
import { catalogOrder } from './order'
import type { CatalogProject } from './types'
import { cmsReadTimeout } from '../cms/budget'
import type { CmsTag } from '../cms/tags'
import { readSnapshot } from '../cms/snapshot'
import { CMSUnavailableError, fetchCMS } from '../../server/cms-request'

export const resolveProjectBuilt = cache(async (slug: string, publishedOnly = false): Promise<BuiltItem[] | null> => {
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return null
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  const query = new URLSearchParams({ slug })
  if (publishedOnly) query.set('published', '1')
  return readSnapshot('built', publishedOnly ? `${slug}:published` : slug, async () => {
    const response = await fetchCMS(`${origin}/api/projects/built?${query}`, { headers: { Authorization: `Bearer ${key}` }, next: { revalidate: 30, tags: ['projects'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout('built', 2500)) })
    if (!response.ok) throw new CMSUnavailableError('built', 'http', response.status)
    const data = await response.json()
    if (!Array.isArray(data.items) || !data.items.every(isBuiltItem)) throw new CMSUnavailableError('built', 'invalid-response', response.status)
    return data.items
  }, () => null)
})

export async function resolveBuiltPhotoFallback(project: CatalogProject, ownItems: BuiltItem[] | null, catalog: CatalogProject[], seed: string): Promise<BuiltItem[]> {
  if ((ownItems === null && (project.built?.length || project.hasBuiltPhotos)) || ownItems?.some(item => item.type === 'photo')) return []

  const sameTechnology = catalog.filter(item => item.technology === project.technology && item.slug !== project.slug)
  const candidates = sameTechnology
    .filter(item => item.hasBuiltPhotos === true)
    .map(({ slug }) => ({ id: slug }))
  if (!candidates.length) return []

  const recipients = sameTechnology
    .filter(item => item.hasBuiltPhotos !== true)
    .map(({ slug }) => ({ id: slug }))
  recipients.push({ id: project.slug })
  // Deal one gallery to each recipient before repeating donors of this technology.
  const position = catalogOrder(recipients, `${seed}:recipients`).findIndex(item => item.id === project.slug)
  const donors = catalogOrder(candidates, `${seed}:donors`)
  const donor = donors[position % donors.length]!

  const items = await resolveProjectBuilt(donor.id, true)
  return items?.filter(item => item.type === 'photo') ?? []
}
