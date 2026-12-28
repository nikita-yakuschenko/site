import type { MetadataRoute } from 'next'
import { unstable_rethrow } from 'next/navigation'
import { CmsCatalogProvider } from '../lib/catalog/cms-provider'
import { EXPOSITION_PLACES } from '../lib/exposition'
import { SITE } from '../lib/site'
import { isCMSUnavailable } from '../server/cms-request'
import { searchOrigin } from '../server/search-origin'
import { listJournalPosts } from './journal/archive'
import { journalIndexable } from './journal/indexing'
import { articleTopics, headerTopics } from './journal/content'

const PAGES = [
  '/',
  '/catalog',
  '/about',
  '/manufacture',
  '/exposition',
  '/business',
  '/family-mortgage',
  '/it-mortgage',
  '/basic-mortgage',
  '/stories',
  '/dealers',
  '/referral',
  '/factory-open-day',
  '/privacy',
  '/cookies',
  '/contacts',
]

const JOURNAL_TOPICS = [
  ...headerTopics.filter(topic => topic.slug !== 'news' && topic.slug !== 'articles').map(topic => topic.slug),
  ...articleTopics.map(topic => topic.slug),
]

function projectPath(slug: string): string | null {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null
  return `/catalog/${slug}`
}

function journalEntry(path: string, publishedAt?: string): MetadataRoute.Sitemap[number] {
  if (!publishedAt) return { url: path }
  const lastModified = new Date(publishedAt)
  return Number.isNaN(lastModified.getTime()) ? { url: path } : { url: path, lastModified }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await searchOrigin()
  const projects = await new CmsCatalogProvider('live')
    .list({ siteCode: SITE.code })
    .then(result => result.items)
    .catch(async (error: unknown) => {
      unstable_rethrow(error)
      if (!isCMSUnavailable(error)) throw error
      // При сбое CMS сохраняем карточки из кэша, но без lastmod: дата могла устареть.
      try {
        const { items } = await new CmsCatalogProvider().list({ siteCode: SITE.code })
        return items.map(({ slug }) => ({ slug, updatedAt: undefined }))
      } catch (cacheError) {
        unstable_rethrow(cacheError)
        if (!isCMSUnavailable(cacheError)) throw cacheError
        return []
      }
    })
  const paths = [
    ...PAGES,
    ...EXPOSITION_PLACES.map(place => `/exposition/${place.slug}`),
    ...projects.flatMap(project => {
      const path = projectPath(project.slug)
      return path ? [path] : []
    }),
  ]
  const updatedAt = new Map(projects.flatMap(project => {
    const path = projectPath(project.slug)
    return path && project.updatedAt ? [[path, project.updatedAt] as const] : []
  }))
  const journal = (await journalIndexable()) ? [
    journalEntry('/journal'),
    ...JOURNAL_TOPICS.map(slug => journalEntry(`/journal/topic/${slug}`)),
    ...listJournalPosts().map(post => journalEntry(`/journal/${post.slug}`, post.publishedAt)),
  ] : []
  return [
    ...[...new Set(paths)].map(path => {
      // lastmod только там, где у записи есть дата обновления: у страниц и площадок её нет.
      const lastModified = updatedAt.get(path)
      return { url: new URL(path, origin).href, ...(lastModified ? { lastModified } : {}) }
    }),
    ...journal.map(entry => ({ ...entry, url: new URL(entry.url, origin).href })),
  ]
}
