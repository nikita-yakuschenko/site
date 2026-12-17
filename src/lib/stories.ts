import 'server-only'
import { cache } from 'react'
import { connection } from 'next/server'
import type { StoryProjectDetails } from './story-project-details'
import type { CmsTag } from './cms/tags'
import { cmsReadTimeout } from './cms/budget'
import { readSnapshot } from './cms/snapshot'
import { CMSUnavailableError, fetchCMS } from '../server/cms-request'

export type StoryVideo = { provider: 'kinescope'; id: string } | { provider: 'vk'; oid: number; id: string }

export type PublicStoryCard = {
  mark: 'individual' | 'discontinued' | null
  title: string
  text: string
  image: string
  href: string
  label: string
  project?: StoryProjectDetails
}

export type PublicStory = {
  slug: string
  heading: string
  subtitle: string
  place: string
  year: number
  kind: 'family' | 'business'
  binding: 'catalog' | 'individual' | 'discontinued'
  duration: string
  poster: string
  video: StoryVideo | null
  card: PublicStoryCard | null
}

function cmsOrigin() {
  return process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
}

function isStory(value: unknown): value is PublicStory {
  if (!value || typeof value !== 'object') return false
  const story = value as PublicStory
  return typeof story.slug === 'string' && typeof story.heading === 'string' && typeof story.place === 'string' && typeof story.year === 'number'
}

export const listStories = cache(async (): Promise<PublicStory[]> => {
  await connection()
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return []
  return readSnapshot('stories', 'feed', async () => {
    const response = await fetchCMS(`${cmsOrigin()}/api/stories/feed`, {
      headers: { Authorization: `Bearer ${key}` },
      next: { revalidate: 30, tags: ['stories'] satisfies CmsTag[] },
      signal: AbortSignal.timeout(cmsReadTimeout('stories', 3000)),
    })
    if (!response.ok) throw new CMSUnavailableError('stories', 'http', response.status)
    const data = await response.json()
    return Array.isArray(data.items) ? data.items.filter(isStory) : []
  })
})
