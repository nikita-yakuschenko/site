import { unstable_rethrow } from 'next/navigation'
import { readCMSJSON } from './cms/request'
import { cmsReadTimeout } from './cms/budget'
import { decodeObject } from '../server/cms-request'
import type { TrafficRegion } from './region-traffic'
import type { CmsTag } from './cms/tags'

// Публичный номер счётчика с прода. Пока в CMS пусто — сайт берёт его или ENV.
export const fallbackMetricaCounterId = '96524478'
const moscowMetricaCounterId = 114086900

function cmsOrigin() {
  return process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
}

function envMetricaCounterId() {
  const fromEnv = Number(process.env.NEXT_PUBLIC_YM_ID) || 0
  return fromEnv > 0 ? String(fromEnv) : ''
}

function envMapsApiKey() {
  return (process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY ?? '').trim()
}

export async function activeMetricaCounterId(siteRegion: TrafficRegion | null) {
  const fallbackCounter = siteRegion === 'msk'
    ? moscowMetricaCounterId
    : Number(envMetricaCounterId() || fallbackMetricaCounterId)
  try {
    const data = await readCMSJSON('settings.metrica', `${cmsOrigin()}/api/globals/lead-delivery/metrica`, {
      next: { revalidate: 30, tags: ['settings'] satisfies CmsTag[] },
      signal: AbortSignal.timeout(cmsReadTimeout('settings.metrica', 3000)),
    }, decodeObject)
    if (data.enabled === false) return 0
    if (siteRegion === 'msk') return moscowMetricaCounterId
    if (data.configured && !data.counterId) return 0
    const counterId = typeof data.counterId === 'string' ? data.counterId.trim() : ''
    if (/^\d{6,12}$/.test(counterId)) return Number(counterId)
    return fallbackCounter
  } catch (error) {
    unstable_rethrow(error)
    return fallbackCounter
  }
}

export async function activeMapsApiKey() {
  try {
    const data = await readCMSJSON('settings.maps', `${cmsOrigin()}/api/globals/lead-delivery/maps-key`, {
      next: { revalidate: 30, tags: ['settings'] satisfies CmsTag[] },
      signal: AbortSignal.timeout(cmsReadTimeout('settings.maps', 3000)),
    }, decodeObject)
    if (data.enabled === false) return ''
    const key = typeof data.key === 'string' ? data.key.trim() : ''
    if (/^[a-zA-Z0-9-]{20,80}$/.test(key)) return key
    // Пока ключ не сохранён в CMS — берём ENV сайта, чтобы карта не пропала.
    return envMapsApiKey()
  } catch (error) {
    unstable_rethrow(error)
    return envMapsApiKey()
  }
}
