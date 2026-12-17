import { headers } from 'next/headers'
import { regionFromSiteHost } from '../../lib/region-traffic'

/**
 * Журнал индексируется только на основном хосте: на msk.avgst.ru те же статьи
 * повторяют avgst.ru, поэтому там страницы журнала закрыты от индекса.
 */
export function journalIndexableForHost(host: string | null): boolean {
  return regionFromSiteHost(host) !== 'msk'
}

export async function journalIndexable(): Promise<boolean> {
  return journalIndexableForHost((await headers()).get('host'))
}
