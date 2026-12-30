import type { Payload } from 'payload'
import { b24Call } from '../b24/client'
import {
  metricaDealField,
  offlineConversionCategoryId,
  offlineConversionGoal,
  offlineConversionSendingEnabled,
  offlineConversionStages,
  offlineConversionTokenEnv,
} from '../config/metrica-offline'

// Сделка, дошедшая до подписания ДСП: текущая стадия в воронке 0 из списка конверсий.
// Пройденные провальные стадии не читаем, поэтому сделка, ушедшая после 130 в LOSE, в выборку не попадает.
export type OfflineDeal = {
  id: string
  dateModify: string
  stageId: string
  counterId: string
  ymUid: string
  clientId: string
  yclid: string
}

export type OfflineIdentifier = { value: string, type: 'client_id' | 'yclid' }

export type UploadRow = OfflineIdentifier & { dealId: string, goal: string, dateTime: string }
export type PlanRow = UploadRow & { counterId: string }

export type OfflineReport = {
  sendEnabled: boolean
  scanned: number
  alreadySent: number
  withoutCounter: number
  withoutIdentifier: number
  tooOld: number
  ready: number
  sent: number
  byCounter: Record<string, number>
  skipped: { dealId: string, reason: string }[]
}

const text = (value: unknown) => typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
const validCounter = /^\d{6,12}$/
// Метрика принимает офлайн-конверсии за последние три недели; более старые не грузим.
export const offlineConversionMaxAgeDays = 21

export function isConversionStage(stageId: string) {
  return (offlineConversionStages as readonly string[]).includes(stageId)
}

// ym_uid и client_id — это ClientId Метрики; yclid лежит в отдельной колонке.
export function dealIdentifier(deal: OfflineDeal): OfflineIdentifier | null {
  if (deal.ymUid) return { value: deal.ymUid, type: 'client_id' }
  if (deal.clientId) return { value: deal.clientId, type: 'client_id' }
  if (deal.yclid) return { value: deal.yclid, type: 'yclid' }
  return null
}

// DateTime Метрики — местное время счётчика (все счётчики московские), формат YYYY-MM-DD HH:MM:SS.
export function apiDateTime(value: string | Date) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const local = new Date(date.getTime() + 3 * 60 * 60 * 1000)
  return local.toISOString().slice(0, 19).replace('T', ' ')
}

function csvCell(value: string) {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function buildOfflineCsv(rows: UploadRow[]) {
  const lines = rows.map(row => [
    row.type === 'client_id' ? row.value : '',
    row.type === 'yclid' ? row.value : '',
    row.goal,
    row.dateTime,
  ].map(csvCell).join(','))
  return ['ClientId,Yclid,Target,DateTime', ...lines].join('\n')
}

export function planOfflineConversions(deals: OfflineDeal[], sentDealIds: Set<string>, now = new Date()): { rows: PlanRow[], report: Omit<OfflineReport, 'sendEnabled' | 'sent'> } {
  const report: Omit<OfflineReport, 'sendEnabled' | 'sent'> = {
    scanned: deals.length,
    alreadySent: 0,
    withoutCounter: 0,
    withoutIdentifier: 0,
    tooOld: 0,
    ready: 0,
    byCounter: {},
    skipped: [],
  }
  const rows: PlanRow[] = []
  const goal = offlineConversionGoal()
  const oldest = now.getTime() - offlineConversionMaxAgeDays * 24 * 60 * 60 * 1000
  for (const deal of deals) {
    if (sentDealIds.has(deal.id)) {
      report.alreadySent++
      continue
    }
    if (!validCounter.test(deal.counterId)) {
      report.withoutCounter++
      report.skipped.push({ dealId: deal.id, reason: 'нет счётчика Метрики' })
      continue
    }
    if (new Date(deal.dateModify).getTime() < oldest) {
      report.tooOld++
      report.skipped.push({ dealId: deal.id, reason: 'стадия пройдена больше 21 дня назад' })
      continue
    }
    const identifier = dealIdentifier(deal)
    if (!identifier) {
      report.withoutIdentifier++
      report.skipped.push({ dealId: deal.id, reason: 'нет ym_uid, client_id или yclid' })
      continue
    }
    rows.push({ ...identifier, dealId: deal.id, counterId: deal.counterId, goal, dateTime: apiDateTime(deal.dateModify) })
    report.ready++
    report.byCounter[deal.counterId] = (report.byCounter[deal.counterId] || 0) + 1
  }
  return { rows, report }
}

export type OfflineConversionsDeps = {
  readDeals: () => Promise<OfflineDeal[]>
  sentDealIds: () => Promise<Set<string>>
  markSent: (row: PlanRow) => Promise<void>
  upload: (counterId: string, identifierType: OfflineIdentifier['type'], rows: UploadRow[], token: string) => Promise<void>
  send: boolean
  token: string
  now?: Date
}

export async function runOfflineConversions(deps: OfflineConversionsDeps): Promise<OfflineReport> {
  const { rows, report } = planOfflineConversions(await deps.readDeals(), await deps.sentDealIds(), deps.now)
  const full: OfflineReport = { sendEnabled: deps.send, ...report, sent: 0 }
  if (!deps.send) return full
  if (!deps.token) throw new Error(`Для отправки задайте ${offlineConversionTokenEnv}`)
  // client_id и yclid уходят разными выгрузками: тип идентификатора задаётся параметром запроса.
  const batches = new Map<string, PlanRow[]>()
  for (const row of rows) {
    const key = `${row.counterId}:${row.type}`
    batches.set(key, [...(batches.get(key) || []), row])
  }
  for (const batch of batches.values()) {
    await deps.upload(batch[0].counterId, batch[0].type, batch, deps.token)
    for (const row of batch) await deps.markSent(row)
    full.sent += batch.length
  }
  return full
}

export async function readOfflineDeals(payload: Payload): Promise<OfflineDeal[]> {
  const filter = { CATEGORY_ID: offlineConversionCategoryId, STAGE_ID: [...offlineConversionStages] }
  const select = ['ID', 'DATE_MODIFY', 'STAGE_ID', metricaDealField.counter, metricaDealField.ymUid, metricaDealField.clientId, metricaDealField.yclid]
  const deals: OfflineDeal[] = []
  for (let start = 0; ; start += 50) {
    const page = await b24Call<Record<string, unknown>[] | null>(payload, 'crm.deal.list', { filter, select, order: { ID: 'ASC' }, start })
    if (!Array.isArray(page) || !page.length) break
    for (const row of page) {
      deals.push({
        id: text(row.ID),
        dateModify: text(row.DATE_MODIFY),
        stageId: text(row.STAGE_ID),
        counterId: text(row[metricaDealField.counter]),
        ymUid: text(row[metricaDealField.ymUid]),
        clientId: text(row[metricaDealField.clientId]),
        yclid: text(row[metricaDealField.yclid]),
      })
    }
    if (page.length < 50) break
  }
  return deals
}

export async function uploadOfflineConversions(counterId: string, identifierType: OfflineIdentifier['type'], rows: UploadRow[], token: string) {
  const form = new FormData()
  form.set('file', new Blob([buildOfflineCsv(rows)], { type: 'text/csv' }), 'offline-conversions.csv')
  const query = identifierType === 'yclid' ? 'YCLID' : 'CLIENT_ID'
  const response = await fetch(`https://api-metrika.yandex.net/management/v1/counter/${encodeURIComponent(counterId)}/offline_conversions/upload?client_id_type=${query}`, {
    method: 'POST',
    headers: { Authorization: `OAuth ${token}` },
    body: form,
    signal: AbortSignal.timeout(30000),
    redirect: 'error',
  })
  if (!response.ok) throw new Error(`Метрика отклонила выгрузку счётчика ${counterId}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`)
}

export function metricaOfflineSettings() {
  return {
    send: offlineConversionSendingEnabled(),
    token: (process.env[offlineConversionTokenEnv] || '').trim(),
  }
}
