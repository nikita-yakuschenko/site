import { cmsReadTimeout } from '../cms/budget'
import type { CmsTag } from '../cms/tags'
import { readSnapshot } from '../cms/snapshot'
import { CMSUnavailableError, fetchCMS } from '../../server/cms-request'

const defaultOrder = ['ProjectExteriors', 'ProjectPlans', 'ProjectInteriors', 'ProjectBuilt', 'MortgageCalculator', 'ProjectConfig', 'ReadyHomeOffer', 'ProjectNextSteps', 'ProjectSimilar', 'contactsSection']
export async function getProjectPageOrder(slug: string): Promise<string[]> {
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  return readSnapshot('page-order', slug, async () => {
    const response = await fetchCMS(`${origin}/api/projects/page-order?slug=${encodeURIComponent(slug)}`, { next: { revalidate: 30, tags: ['projects', 'pages'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout('page-order', 2500)) })
    if (!response.ok) throw new CMSUnavailableError('page-order', 'http', response.status)
    const { order } = await response.json()
    if (!(Array.isArray(order) && order.length === defaultOrder.length && new Set(order).size === order.length && order.every(key => defaultOrder.includes(key)))) throw new CMSUnavailableError('page-order', 'invalid-response', response.status)
    return [...order.filter((key: string) => key !== 'contactsSection'), 'contactsSection']
  }, () => defaultOrder)
}
