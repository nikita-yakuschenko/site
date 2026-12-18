import type { LeadInput } from '../../../src/lib/leads'
import { leadTitle } from './lead-title'
import { marketingDetails, requestDetails } from './lead-summary'
import { attributionKeys, type Attribution } from '../../../src/lib/lead-attribution'

export type RoistatCounter = { projectId?: string | null; connectedAt?: string | null; enabled?: boolean | null }

export type LeadDeliveryMode = 'disabled' | 'test' | 'webhook' | 'roistat'

export type LeadDeliverySettings = {
  mode?: LeadDeliveryMode | null
  url?: string | null
  authorizationEnv?: string | null
  roistatWebhookUrl?: string | null
  // Payload stores counters as JSON; runtime still normalizes them to RoistatCounter[].
  roistatCounters?: RoistatCounter[] | { [k: string]: unknown } | unknown[] | string | number | boolean | null
  deliveryEnabled?: boolean | null
}

// Запасной адрес, если в настройках поле ещё пустое. Новый адрес сохраняется в глобале lead-delivery.
export const roistatWebhookEnv = 'ROISTAT_UNIVERSAL_WEBHOOK_URL'

// Номер проекта публичный, тот же, что на старом сайте. Сайт использует его, пока в настройках нет своего списка.
export const fallbackRoistatProjectId = 'a8d2dafd7f03641ecee21e18684113d2'
export const fallbackRoistatConnectedAt = '2026-10-18'

const deliveryModes: LeadDeliveryMode[] = ['disabled', 'test', 'webhook', 'roistat']
// Стенд задаёт их в окружении: заданная переменная важнее настройки CMS, пустая не влияет.
export const deliveryModeEnv = 'LEAD_DELIVERY_MODE'
export const deliveryUrlEnv = 'LEAD_DELIVERY_URL'

function deliveryModeFromEnv() {
  const value = text(process.env[deliveryModeEnv])
  if (!value) return null
  if (deliveryModes.includes(value as LeadDeliveryMode)) return value as LeadDeliveryMode
  console.warn(`[cms] ${deliveryModeEnv}=«${value}» не распознан: ожидается disabled, test, webhook или roistat — используется настройка CMS`)
  return null
}

/** Настройки с учётом окружения. Без переменных возвращает тот же объект: поведение из CMS не меняется. */
export function deliverySettingsFromEnv(settings: LeadDeliverySettings): LeadDeliverySettings {
  const mode = deliveryModeFromEnv()
  const url = text(process.env[deliveryUrlEnv])
  if (!mode && !url) return settings
  const effective = mode ? { ...settings, mode } : settings
  // Адрес из окружения принудительный только для режима webhook.
  return url && effective.mode === 'webhook' ? { ...effective, url } : effective
}

/** Подсказка для админки: переменная окружения реально влияет на передачу; сами значения не раскрываются. */
export function deliveryOverriddenByEnv(settings: LeadDeliverySettings) {
  const effective = deliverySettingsFromEnv(settings)
  const envMode = text(process.env[deliveryModeEnv])
  const modeSet = Boolean(envMode) && deliveryModes.includes(envMode as LeadDeliveryMode)
  return modeSet || Boolean(text(process.env[deliveryUrlEnv])) && effective.mode === 'webhook'
}

export function deliveryIsEnabled(settings: LeadDeliverySettings) {
  const effective = deliverySettingsFromEnv(settings)
  return effective.mode !== 'disabled' && effective.deliveryEnabled !== false
}

export function roistatWebhookAddress(settings: LeadDeliverySettings) {
  return text(settings.roistatWebhookUrl) || text(process.env[roistatWebhookEnv])
}

export function roistatWebhookUrlError(value: unknown) {
  const raw = text(value)
  if (!raw) return ''
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && !url.username && !url.password ? '' : 'Укажите адрес HTTPS без логина и пароля'
  } catch {
    return 'Укажите адрес HTTPS'
  }
}

export function normalizeRoistatCounters(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const row = item as RoistatCounter
    const projectId = text(row.projectId)
    if (!/^[a-zA-Z0-9]{8,64}$/.test(projectId)) return []
    const connectedAt = text(row.connectedAt)
    return [{ projectId, connectedAt: /^\d{4}-\d{2}-\d{2}$/.test(connectedAt) ? connectedAt : '', enabled: row.enabled !== false }]
  })
}

// Пустой список значит «настройка ещё не сохранялась»: сайт оставляет прежний счётчик.
export function activeRoistatProjectId(value: unknown) {
  const rows = normalizeRoistatCounters(value)
  if (!rows.length) return { projectId: fallbackRoistatProjectId, configured: false }
  const active = rows.find(row => row.enabled)
  return { projectId: active?.projectId || null, configured: true }
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

// Плоские поля под сопоставление в приёмнике (Roistat, CRM). Исходная заявка остаётся в lead.
export function webhookBody(lead: LeadInput, id: string, title: string) {
  const meta = lead.meta || {}
  const project = text(meta.projectName) || text(meta.project)
  const attribution: Attribution = Object.fromEntries(attributionKeys.flatMap(key => text(meta[key]) ? [[key, text(meta[key])]] : []))
  const comment = [requestDetails(lead), marketingDetails(lead)].filter(Boolean).join('\n\n')
  const { name, ...leadWithoutName } = lead
  const passport = lead.formId === 'project-passport'
  return {
    id,
    title,
    ...(passport ? {} : { name }),
    phone: lead.phone,
    email: text(meta.email),
    comment,
    roistat: text(meta.roistatVisit),
    page: lead.sourceUrl ? new URL(lead.sourceUrl).origin + new URL(lead.sourceUrl).pathname : '',
    form: lead.formId || '',
    project,
    ...attribution,
    lead: passport ? leadWithoutName : lead,
  }
}

export async function deliverLead(settings: LeadDeliverySettings, lead: LeadInput, id: string, request: typeof fetch = fetch, title = leadTitle(lead)) {
  settings = deliverySettingsFromEnv(settings)
  if (!deliveryIsEnabled(settings)) throw new Error('integration-disabled')
  if (settings.mode === 'test') return { status: 'test' as const }
  const roistat = settings.mode === 'roistat'
  const address = roistat ? roistatWebhookAddress(settings) : settings.mode === 'webhook' ? settings.url : null
  if (roistat && !address) throw new Error('integration-secret-missing')
  if (roistat && roistatWebhookUrlError(address)) throw new Error('integration-url-invalid')
  if (!address) throw new Error('integration-disabled')
  const url = new URL(address)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('integration-url-invalid')
  const authorization = !roistat && settings.authorizationEnv ? process.env[settings.authorizationEnv] : undefined
  if (!roistat && settings.authorizationEnv && !authorization) throw new Error('integration-secret-missing')
  const response = await request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Request-ID': id, ...(authorization ? { Authorization: authorization } : {}) }, body: JSON.stringify(webhookBody(lead, id, title)), redirect: 'error', signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error('integration-delivery-failed')
  return { status: 'sent' as const }
}
