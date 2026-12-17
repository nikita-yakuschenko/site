import 'server-only'
import { cache } from 'react'
import { connection } from 'next/server'
import { FixtureCatalogProvider } from './fixture-provider'
import { CATALOG_PROJECTS } from './projects'
import { readCMSJSON } from '../cms/request'
import { cmsReadTimeout } from '../cms/budget'
import { readSnapshot } from '../cms/snapshot'
import { CMSUnavailableError, decodeCatalog, recordCMSFailure } from '../../server/cms-request'
import type { CmsTag } from '../cms/tags'
import type { CatalogProject, ProjectCatalogProvider, ProjectQuery, SiteCatalogContext } from './types'

const readCatalog = cache(async (slug: string | undefined, live: boolean): Promise<CatalogProject[]> => {
  // CI's production-build browser gate uses published-shape fixtures without
  // granting untrusted pull-request code access to the production CMS token.
  if (process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG === '1') {
    const projects = CATALOG_PROJECTS.map(project => ({ ...project, regionalSpecialPrices: project.technology === 'modular' ? { nn: 850_000, msk: 1_250_000 } : { nn: 1_700_000, msk: 2_100_000 } }))
    return slug ? projects.filter(project => project.slug === slug) : projects
  }
  // CMS records are added after deployment; always read them at request time.
  await connection()
  // A failed read keeps the last known list; without one it fails and the page degrades honestly.
  return readSnapshot('catalog', slug ?? 'all', async () => {
    const key = process.env.CMS_SITE_API_KEY
    if (!key) {
      recordCMSFailure('catalog', 'not-configured')
      throw new CMSUnavailableError('catalog', 'not-configured')
    }
    const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
    const url = `${origin}/api/projects/catalog${slug ? `?slug=${encodeURIComponent(slug)}` : ''}`
    const headers = { Authorization: `Bearer ${key}` }
    const signal = AbortSignal.timeout(cmsReadTimeout('catalog', 2500))
    // A data-cache entry with `revalidate` is stale-while-revalidate: the first request
    // after the window renders the previous body and refreshes in the background. The
    // sitemap is read by crawlers far less often than the window, so it must not report
    // `updatedAt` from that entry; every other caller keeps the shared cached read.
    if (live) return readCMSJSON('catalog', url, { headers, cache: 'no-store', signal }, decodeCatalog)
    return readCMSJSON('catalog', url, { headers, next: { revalidate: 30, tags: ['projects', 'prices'] satisfies CmsTag[] }, signal }, decodeCatalog)
  })
})

export class CmsCatalogProvider implements ProjectCatalogProvider {
  /** `live` is for the sitemap: CMS `updatedAt` no later than the 30 s revalidate window. */
  constructor(private readonly read: 'cached' | 'live' = 'cached') {}
  async list(query: ProjectQuery) {
    // Reuse filtering and ordering, supplying only records obtained from CMS.
    return new FixtureCatalogProvider(await readCatalog(undefined, this.read === 'live')).list(query)
  }
  async getBySlug(slug: string, _context: SiteCatalogContext): Promise<CatalogProject | null> {
    // These names cannot exist under the CMS slug contract; no upstream lookup is needed.
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null
    return (await readCatalog(slug, this.read === 'live'))[0] || null
  }
}
