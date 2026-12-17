import { readCMSJSON } from './cms/request'
import { cmsReadTimeout } from './cms/budget'
import { readSnapshot } from './cms/snapshot'
import { decodeObject } from '../server/cms-request'
import { SETTINGS_REVALIDATE_SECONDS, type CmsTag } from './cms/tags'

// Публичный номер проекта старого сайта. Используется, пока в CMS ещё нет своего списка.
export const fallbackRoistatProjectId = 'a8d2dafd7f03641ecee21e18684113d2'

export async function activeRoistatProjectId() {
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  const data = await readSnapshot('settings.roistat', 'lead-delivery', () => readCMSJSON('settings.roistat', `${origin}/api/globals/lead-delivery/counter`, {
    next: { revalidate: SETTINGS_REVALIDATE_SECONDS, tags: ['settings'] satisfies CmsTag[] },
    signal: AbortSignal.timeout(cmsReadTimeout('settings.roistat', 3000)),
  }, decodeObject), () => null)
  if (!data) return fallbackRoistatProjectId
  if (data.configured && !data.projectId) return null
  const projectId = typeof data.projectId === 'string' ? data.projectId.trim() : ''
  return /^[a-zA-Z0-9]{8,64}$/.test(projectId) ? projectId : fallbackRoistatProjectId
}
