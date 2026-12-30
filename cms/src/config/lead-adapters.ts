import type { LeadInput } from '../../../src/lib/leads'
import { leadTitle } from './lead-title'
import { metricaDealField } from './metrica-offline'
import { marketingDetails, requestDetails } from './lead-summary'
import { attributionKeys, type Attribution } from '../../../src/lib/lead-attribution'

export type RoistatCounter = { projectId?: string | null; connectedAt?: string | null; enabled?: boolean | null }

export type LeadDeliveryMode = 'disabled' | 'test' | 'webhook' | 'roistat' | 'bitrix'

export type LeadDeliverySettings = {
  mode?: LeadDeliveryMode | null
  url?: string | null
  authorizationEnv?: string | null
  roistatWebhookUrl?: string | null
  bitrixCategoryId?: string | null
  bitrixStageId?: string | null
  bitrixAssignedById?: string | null
  // Payload stores counters as JSON; runtime still normalizes them to RoistatCounter[].
  roistatCounters?: RoistatCounter[] | { [k: string]: unknown } | unknown[] | string | number | boolean | null
  deliveryEnabled?: boolean | null
}

// Запасной адрес, если в настройках поле ещё пустое. Новый адрес сохраняется в глобале lead-delivery.
export const roistatWebhookEnv = 'ROISTAT_UNIVERSAL_WEBHOOK_URL'

// Номер проекта публичный, тот же, что на старом сайте. Сайт использует его, пока в настройках нет своего списка.
export const fallbackRoistatProjectId = 'a8d2dafd7f03641ecee21e18684113d2'
export const fallbackRoistatConnectedAt = '2026-10-18'

const deliveryModes: LeadDeliveryMode[] = ['disabled', 'test', 'webhook', 'roistat', 'bitrix']
// Стенд задаёт их в окружении: заданная переменная важнее настройки CMS, пустая не влияет.
export const deliveryModeEnv = 'LEAD_DELIVERY_MODE'
export const deliveryUrlEnv = 'LEAD_DELIVERY_URL'
export const bitrixCategoryEnv = 'LEAD_DELIVERY_CATEGORY'
export const bitrixStageEnv = 'LEAD_DELIVERY_STAGE'
export const bitrixAssignedEnv = 'LEAD_DELIVERY_ASSIGNED'

function bitrixAssignedFromEnv() {
  const value = text(process.env[bitrixAssignedEnv])
  if (!value) return null
  if (/^\d+$/.test(value)) return value
  console.warn(`[cms] ${bitrixAssignedEnv}=«${value}» не распознан: ожидается числовой ID сотрудника — используется настройка CMS`)
  return null
}

function deliveryModeFromEnv() {
  const value = text(process.env[deliveryModeEnv])
  if (!value) return null
  if (deliveryModes.includes(value as LeadDeliveryMode)) return value as LeadDeliveryMode
  console.warn(`[cms] ${deliveryModeEnv}=«${value}» не распознан: ожидается disabled, test, webhook, roistat или bitrix — используется настройка CMS`)
  return null
}

/** Настройки с учётом окружения. Без переменных возвращает тот же объект: поведение из CMS не меняется. */
export function deliverySettingsFromEnv(settings: LeadDeliverySettings): LeadDeliverySettings {
  const mode = deliveryModeFromEnv()
  const url = text(process.env[deliveryUrlEnv])
  if (!mode && !url) return settings
  const effective = mode ? { ...settings, mode } : settings
  // Адрес из окружения принудительный для режимов, которые ходят на свой вебхук.
  return url && (effective.mode === 'webhook' || effective.mode === 'bitrix') ? { ...effective, url } : effective
}

/** Подсказка для админки: переменная окружения реально влияет на передачу; сами значения не раскрываются. */
export function deliveryOverriddenByEnv(settings: LeadDeliverySettings) {
  const effective = deliverySettingsFromEnv(settings)
  const envMode = text(process.env[deliveryModeEnv])
  const modeSet = Boolean(envMode) && deliveryModes.includes(envMode as LeadDeliveryMode)
  return modeSet || Boolean(text(process.env[deliveryUrlEnv])) && (effective.mode === 'webhook' || effective.mode === 'bitrix') || bitrixAssignedFromEnv() !== null
}

export function deliveryIsEnabled(settings: LeadDeliverySettings) {
  const effective = deliverySettingsFromEnv(settings)
  return effective.mode !== 'disabled' && effective.deliveryEnabled !== false
}

/**
 * Уходит ли заявка наружу.
 *
 * Приём отключён глобально, включён тестовый режим или снят тумблер передачи —
 * значит, заявка остаётся только в CMS. Иначе передача ставится в очередь.
 */
export function deliveryState(settings: LeadDeliverySettings) {
  return settings.deliveryEnabled === false || settings.mode === 'disabled' || settings.mode === 'test' ? 'none' as const : 'queued' as const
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

/** Защита от плоского webhookBody: Битрикс24 принимает его без ошибки и создаёт пустую сделку. */
function bitrixHost(hostname: string) {
  return hostname === 'bitrix24.ru' || hostname.endsWith('.bitrix24.ru')
}

function bitrixId(value: unknown) {
  const id = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : ''
  return /^\d+$/.test(id) ? id : ''
}

// Тело ответа важнее кода: Битрикс24 отвечает 200 и на неуспешный вызов.
async function bitrixCall(request: typeof fetch, base: URL, method: string, fields: Record<string, unknown>) {
  const response = await request(`${base.href.replace(/\/+$/, '')}/${method}.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error('integration-delivery-failed')
  const data = await response.json().catch(() => null) as { result?: unknown; error?: unknown } | null
  if (!data || data.error || data.result == null || data.result === false) throw new Error('integration-delivery-failed')
  return data.result
}

function quizAnswersText(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return value.flatMap(item => {
    if (typeof item === 'string') return [item.trim()]
    if (!item || typeof item !== 'object') return []
    const row = item as Record<string, unknown>
    // У серверной заявки title — вопрос, label — подпись выбранного варианта.
    const label = text(row.question) || text(row.title) || text(row.label)
    const answer = text(row.answer) || text(row.label) || text(row.value) || text(row.text)
    return [[label, answer].filter(Boolean).join(': ')]
  }).filter(Boolean).join('\n')
  if (value && typeof value === 'object') return Object.entries(value as Record<string, unknown>).filter(([, answer]) => text(answer)).map(([label, answer]) => `${label}: ${text(answer)}`).join('\n')
  return ''
}

async function deliverBitrixLead(settings: LeadDeliverySettings, base: URL, lead: LeadInput, request: typeof fetch, title: string) {
  const meta = lead.meta || {}
  const category = text(process.env[bitrixCategoryEnv]) || text(settings.bitrixCategoryId)
  // Без категории Битрикс24 молча создаст сделку в воронке 0.
  if (!/^\d+$/.test(category)) throw new Error('integration-category-missing')
  const stage = text(process.env[bitrixStageEnv]) || text(settings.bitrixStageId) || `C${category}:NEW`
  const forceTest = (process.env.LEAD_DELIVERY_FORCE_TEST || '').trim() === '1'
  const name = text(lead.name)
  const email = text(meta.email)
  const contact: Record<string, unknown> = { PHONE: [{ VALUE: lead.phone, VALUE_TYPE: 'WORK' }] }
  if (name) contact.NAME = forceTest ? `[DEV] ${name}` : name
  if (email) contact.EMAIL = [{ VALUE: email, VALUE_TYPE: 'WORK' }]
  let contactId = ''
  let contactFailure = false
  try {
    contactId = bitrixId(await bitrixCall(request, base, 'crm.contact.add', contact))
    if (!contactId) contactFailure = true
  } catch {
    // Текст ошибки не переносим: он может содержать адрес с токеном.
    contactFailure = true
  }
  const assigned = bitrixAssignedFromEnv() ?? text(settings.bitrixAssignedById)
  // Сайт присылает ответы как meta.answers: так их шлют оба клиента квиза. Старые имена оставлены для совместимости.
  const quizAnswers = quizAnswersText(meta.answers ?? meta.quizAnswers ?? meta.quiz_answers)
  const quizResult = text(meta.quizResult) || text(meta.quiz_result)
  const comments = [requestDetails(lead), marketingDetails(lead)].filter(Boolean).join('\n\n')
  const commentText = contactFailure ? [comments, 'Контакт не создан в Битрикс24'].filter(Boolean).join('\n\n') : comments
  // Пустое название Битрикс24 показывает как «Сделка #N»; подставляем понятную заглушку.
  const subject = text(title) || 'Заявка с сайта'
  // Счётчик нужен офлайн-выгрузке: по нему сделка находит рекламу в Метрике.
  const metricaCounter = text(meta.metricaCounterId)
  const fields: Record<string, unknown> = {
    TITLE: forceTest ? `[DEV] ${subject}` : subject,
    CATEGORY_ID: Number(category),
    STAGE_ID: stage,
    ...(commentText ? { COMMENTS: commentText } : {}),
    ...(contactId ? { CONTACT_ID: Number(contactId) } : {}),
    ...(assigned ? { ASSIGNED_BY_ID: /^\d+$/.test(assigned) ? Number(assigned) : assigned } : {}),
    ...(lead.sourceUrl ? { UF_CRM_1792569073285: lead.sourceUrl } : {}),
    ...(/^\d{6,12}$/.test(metricaCounter) ? { [metricaDealField.counter]: metricaCounter } : {}),
    ...(quizAnswers ? { UF_CRM_QUIZ_ANSWERS: quizAnswers } : {}),
    ...(quizResult ? { UF_CRM_QUIZ_RESULT: quizResult } : {}),
    ...(forceTest ? { SOURCE_DESCRIPTION: 'dev-стенд' } : {}),
  }
  const dealId = bitrixId(await bitrixCall(request, base, 'crm.deal.add', fields))
  if (!dealId) throw new Error('integration-delivery-failed')
  return { status: 'sent' as const, externalId: dealId, ...(contactId ? { externalContactId: contactId } : {}) }
}

export type DeliveryResult = { status: 'sent' | 'test'; externalId?: string; externalContactId?: string }

export async function deliverLead(settings: LeadDeliverySettings, lead: LeadInput, id: string, request: typeof fetch = fetch, title = leadTitle(lead)): Promise<DeliveryResult> {
  settings = deliverySettingsFromEnv(settings)
  if (!deliveryIsEnabled(settings)) throw new Error('integration-disabled')
  if (settings.mode === 'test') return { status: 'test' as const }
  const roistat = settings.mode === 'roistat'
  const bitrix = settings.mode === 'bitrix'
  const address = roistat ? roistatWebhookAddress(settings) : settings.mode === 'webhook' || bitrix ? settings.url : null
  if (roistat && !address) throw new Error('integration-secret-missing')
  if (roistat && roistatWebhookUrlError(address)) throw new Error('integration-url-invalid')
  if (!address) throw new Error('integration-disabled')
  const url = new URL(address)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('integration-url-invalid')
  if (settings.mode === 'webhook' && bitrixHost(url.hostname)) throw new Error('Для Битрикс24 используйте отдельный режим отправки')
  if (bitrix) return deliverBitrixLead(settings, url, lead, request, title)
  const authorization = !roistat && settings.authorizationEnv ? process.env[settings.authorizationEnv] : undefined
  if (!roistat && settings.authorizationEnv && !authorization) throw new Error('integration-secret-missing')
  const response = await request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Request-ID': id, ...(authorization ? { Authorization: authorization } : {}) }, body: JSON.stringify(webhookBody(lead, id, title)), redirect: 'error', signal: AbortSignal.timeout(20000) })
  // Тело ответа важнее кода: Roistat отвечает 200 и на настоящий отказ.
  const body = (await response.text().catch(() => '')).trim()
  let data: Record<string, unknown> | null = null
  try {
    const parsed = JSON.parse(body)
    data = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null
  } catch {}
  const rejected = data?.status === 'error'
  // Одна строка на доставку: только ответ интеграции, без тела заявки с персональными данными.
  const line = `[cms] доставка заявки: request=${id} form=${lead.formId || '-'} http=${response.status} json=${data ? 'да' : 'нет'} roistat=${body.replace(/\s+/g, ' ').slice(0, 300) || '-'}`
  if (response.ok && !rejected) console.info(line)
  else console.warn(line)
  if (!response.ok) throw new Error('integration-delivery-failed')
  if (rejected) throw new Error(`integration-delivery-failed: ${[text(data?.error), text(data?.description)].filter(Boolean).join(' — ') || 'status error'}`)
  return { status: 'sent' as const }
}
