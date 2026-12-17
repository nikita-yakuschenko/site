import 'server-only'
import { configurationTiers, type ConfigurationData } from './project-configurations-data'
import type { PricedTier } from './tiers'
import type { SharedConfigurationContent } from './configuration-content'
import { CMSUnavailableError, fetchCMS, isCMSUnavailable, recordConfigurationOutcome, type ConfigurationOutcome } from '../../server/cms-request'
import { cmsReadTimeout } from '../cms/budget'
import type { CmsTag } from '../cms/tags'
import { rememberSnapshot, recallFailed } from '../cms/snapshot'

export async function resolveProjectConfigurations(slug: string, requestId?: string, pageRoute?: string): Promise<PricedTier[] | null> {
  if (process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG === '1') {
    const { CATALOG_PROJECTS } = await import('./projects')
    const { configurationKeys } = await import('./configuration-rules')
    const project = CATALOG_PROJECTS.find(item => item.slug === slug)
    if (!project || project.readyHome) return null
    return configurationTiers(configurationKeys(project.technology === 'modular').map((key, index) => ({
      key, price: (index + 1) * 1_000_000,
      regionalPrices: { nn: (index + 1) * 1_000_000, msk: (index + 1) * 1_000_000 + 500_000 },
      specialPrices: { nn: (index + 1) * 850_000, msk: (index + 1) * 850_000 + 400_000 },
    })), project.technologyBadge)
  }
  const started = performance.now()
  let outcome: ConfigurationOutcome = 'missing-key'
  let status: number | null = null
  let inputEmpty: boolean | null = null
  let stage: 'network' | 'JSON' | 'transform' = 'network'
  try {
    const key = process.env.CMS_SITE_API_KEY
    if (!key) {
      const saved = await recallFailed<PricedTier[]>('configurations', slug, new CMSUnavailableError('configurations', 'not-configured'))
      return saved?.data ?? null
    }
    const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
    const response = await fetchCMS(`${origin}/api/projects/configurations?slug=${encodeURIComponent(slug)}`, { headers: { Authorization: `Bearer ${key}` }, next: { revalidate: 30, tags: ['projects', 'prices', 'blocks'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout('configurations', 2500)) })
    status = response.status
    if (!response.ok) throw new CMSUnavailableError('configurations', 'http', status)
    stage = 'JSON'
    const data = await response.json() as { configurations: ConfigurationData[]; technologyBadge: string; sharedContent?: SharedConfigurationContent[] }
    stage = 'transform'
    inputEmpty = Array.isArray(data?.configurations) ? data.configurations.length === 0 : null
    const tiers = configurationTiers(data.configurations, data.technologyBadge, data.sharedContent)
    outcome = tiers === null ? inputEmpty === true ? 'empty' : 'transform' : 'success'
    if (tiers) rememberSnapshot('configurations', slug, tiers)
    return tiers
  } catch (error) {
    outcome = isCMSUnavailable(error)
      ? error.reason === 'budget' ? 'timeout' : error.reason === 'http' ? 'non-OK' : stage
      : error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'timeout' : stage
    const saved = await recallFailed<PricedTier[]>('configurations', slug, error)
    return saved?.data ?? null
  } finally {
    recordConfigurationOutcome(slug, requestId, outcome, status, performance.now() - started, inputEmpty, pageRoute)
  }
}
