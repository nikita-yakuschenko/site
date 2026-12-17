import { readCMSJSON } from './cms/request'
import { cmsReadTimeout } from './cms/budget'
import { readSnapshot } from './cms/snapshot'
import { decodeObject } from '../server/cms-request'
import { fallbackMessengerLinks, type MessengerLinks } from './messengers'
import { SETTINGS_REVALIDATE_SECONDS, type CmsTag } from './cms/tags'

function cmsOrigin() {
  return process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
}

function hrefOf(entry: unknown, fallback: string) {
  if (!entry || typeof entry !== 'object') return fallback
  const record = entry as { enabled?: unknown; href?: unknown }
  if (record.enabled === false) return ''
  return typeof record.href === 'string' && record.href ? record.href : fallback
}

export async function activeMessengerLinks(): Promise<MessengerLinks> {
  const fallback = fallbackMessengerLinks()
  const data = await readSnapshot('settings.messengers', 'lead-delivery', () => readCMSJSON('settings.messengers', `${cmsOrigin()}/api/globals/lead-delivery/messengers`, {
    next: { revalidate: SETTINGS_REVALIDATE_SECONDS, tags: ['settings'] satisfies CmsTag[] },
    signal: AbortSignal.timeout(cmsReadTimeout('settings.messengers', 3000)),
  }, decodeObject), () => null)
  if (!data) return fallback
  return {
    max: hrefOf(data.max, fallback.max),
    telegram: hrefOf(data.telegram, fallback.telegram),
    whatsapp: hrefOf(data.whatsapp, fallback.whatsapp),
  }
}
