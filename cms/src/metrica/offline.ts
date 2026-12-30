import type { Payload } from 'payload'
import type { MetricaOfflineConversion } from '../payload-types'
import { b24Call } from '../b24/client'
import {
  metricaDealField,
  offlineConversionCategoryId,
  offlineConversionGoal,
  offlineConversionSendingEnabled,
  offlineConversionStages,
  offlineConversionToken,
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

// DateTime Метрики — Unix Time Stamp в секундах, время UTC (docs: offline-conv, шаг 2).
export function apiTimestamp(value: string | Date) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return String(Math.floor(date.getTime() / 1000))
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
    rows.push({ ...identifier, dealId: deal.id, counterId: deal.counterId, goal, dateTime: apiTimestamp(deal.dateModify) })
    report.ready++
    report.byCounter[deal.counterId] = (report.byCounter[deal.counterId] || 0) + 1
  }
  return { rows, report }
}

export type OfflineConversionsDeps = {
  readDeals: () => Promise<OfflineDeal[]>
  sentDealIds: () => Promise<Set<string>>
  markSent: (row: PlanRow) => Promise<void>
  upload: (counterId: string, rows: UploadRow[], token: string) => Promise<void>
  send: boolean
  token: string
  now?: Date
}

export async function runOfflineConversions(deps: OfflineConversionsDeps): Promise<OfflineReport> {
  const { rows, report } = planOfflineConversions(await deps.readDeals(), await deps.sentDealIds(), deps.now)
  const full: OfflineReport = { sendEnabled: deps.send, ...report, sent: 0 }
  if (!deps.send) return full
  if (!deps.token) throw new Error(`Для отправки задайте ${offlineConversionTokenEnv}`)
  // В одном CSV допустимы обе колонки (ClientId и Yclid), поэтому выгрузка одна на счётчик.
  const batches = new Map<string, PlanRow[]>()
  for (const row of rows) {
    batches.set(row.counterId, [...(batches.get(row.counterId) || []), row])
  }
  for (const batch of batches.values()) {
    await deps.upload(batch[0].counterId, batch, deps.token)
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

export async function uploadOfflineConversions(counterId: string, rows: UploadRow[], token: string) {
  const form = new FormData()
  form.set('file', new Blob([buildOfflineCsv(rows)], { type: 'text/csv' }), 'offline-conversions.csv')
  const response = await fetch(`https://api-metrika.yandex.net/management/v1/counter/${encodeURIComponent(counterId)}/offline_conversions/upload`, {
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
    token: offlineConversionToken(),
  }
}

// Событие Битрикса приносит только ID сделки. Стадию, воронку и счётчик перечитываем
// из портала: телу запроса верить нельзя, иначе можно прислать чужую сделку.
export type EventDeal = OfflineDeal & { categoryId: string }

export async function readOfflineDeal(payload: Payload, dealId: string): Promise<EventDeal | null> {
  const row = await b24Call<Record<string, unknown> | null>(payload, 'crm.deal.get', { id: dealId })
  if (!row || typeof row !== 'object') return null
  return {
    id: text(row.ID) || dealId,
    dateModify: text(row.DATE_MODIFY),
    stageId: text(row.STAGE_ID),
    categoryId: text(row.CATEGORY_ID),
    counterId: text(row[metricaDealField.counter]),
    ymUid: text(row[metricaDealField.ymUid]),
    clientId: text(row[metricaDealField.clientId]),
    yclid: text(row[metricaDealField.yclid]),
  }
}

export type OfflineConversionStatus = 'sending' | 'sent' | 'failed'

export type DealConversionResult = {
  status: 'sent' | 'duplicate' | 'skipped' | 'failed'
  dealId: string
  counterId?: string
  reason?: string
}

export type DealConversionDeps = {
  readDeal: (dealId: string) => Promise<EventDeal | null>
  isSent: (dealId: string) => Promise<boolean>
  claim: (row: PlanRow) => Promise<boolean>
  finish: (dealId: string, status: 'sent' | 'failed', error?: string) => Promise<void>
  upload: (counterId: string, rows: UploadRow[], token: string) => Promise<void>
  send: boolean
  token: string
  now?: Date
}

// Одна сделка по событию: те же правила, что и в ежедневной выгрузке, плюс фиксация
// «отправляется» в журнале, чтобы два события подряд не отправили конверсию дважды.
export async function sendDealConversion(dealId: string, deps: DealConversionDeps): Promise<DealConversionResult> {
  const deal = await deps.readDeal(dealId)
  if (!deal) return { status: 'skipped', dealId, reason: 'сделка не найдена' }
  const counterId = deal.counterId
  if (!deps.send) return { status: 'skipped', dealId, counterId, reason: 'отправка выключена' }
  if (deal.categoryId !== String(offlineConversionCategoryId)) return { status: 'skipped', dealId, counterId, reason: 'сделка в другой воронке' }
  if (!isConversionStage(deal.stageId)) return { status: 'skipped', dealId, counterId, reason: 'стадия не входит в конверсии' }
  if (await deps.isSent(dealId)) return { status: 'duplicate', dealId, counterId }
  if (!deps.token) return { status: 'failed', dealId, counterId, reason: `не задан ${offlineConversionTokenEnv}` }
  const { rows, report } = planOfflineConversions([deal], new Set(), deps.now)
  const row = rows[0]
  if (!row) return { status: 'skipped', dealId, counterId, reason: report.skipped[0]?.reason || 'нечего отправлять' }
  if (!(await deps.claim(row))) return { status: 'duplicate', dealId, counterId, reason: 'отправка уже идёт' }
  try {
    await deps.upload(row.counterId, [row], deps.token)
  } catch (error) {
    const reason = (error instanceof Error ? error.message : 'ошибка выгрузки').slice(0, 400)
    await deps.finish(dealId, 'failed', reason)
    return { status: 'failed', dealId, counterId: row.counterId, reason }
  }
  await deps.finish(dealId, 'sent')
  return { status: 'sent', dealId, counterId: row.counterId }
}

// Журнал: одна строка на сделку. «sent» — отправлено, «failed» — Метрика отказала
// (причина в error, повторить можно), «sending» — отправка идёт прямо сейчас.
export function conversionJournal(payload: Payload) {
  const find = async (dealId: string) => {
    const found = await payload.find({
      collection: 'metrica-offline-conversions',
      where: { dealId: { equals: dealId } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    return found.docs[0] || null
  }
  const save = async (dealId: string, data: Pick<MetricaOfflineConversion, 'counterId' | 'goal' | 'identifier' | 'sentAt' | 'status' | 'error'>) => {
    const existing = await find(dealId)
    if (existing) return payload.update({ collection: 'metrica-offline-conversions', id: existing.id, data, overrideAccess: true })
    return payload.create({ collection: 'metrica-offline-conversions', data: { dealId, ...data }, overrideAccess: true })
  }
  return {
    isSent: async (dealId: string) => (await find(dealId))?.status === 'sent',
    sentDealIds: async () => new Set((await payload.find({
      collection: 'metrica-offline-conversions',
      where: { status: { equals: 'sent' } },
      limit: 0,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })).docs.map(doc => String(doc.dealId))),
    claim: async (row: PlanRow) => {
      try {
        const existing = await find(row.dealId)
        // Повтор по уже отправленной или ещё идущей сделке не должен запускать вторую выгрузку.
        if (existing && existing.status !== 'failed') return false
        await save(row.dealId, {
          counterId: row.counterId,
          goal: row.goal,
          identifier: row.value,
          sentAt: new Date().toISOString(),
          status: 'sending',
          error: null,
        })
        return true
      } catch {
        // Уникальный индекс по сделке: строку уже занял параллельный запрос.
        return false
      }
    },
    finish: async (dealId: string, status: 'sent' | 'failed', error?: string) => {
      const existing = await find(dealId)
      if (!existing) return
      await payload.update({ collection: 'metrica-offline-conversions', id: existing.id, data: { status, error: error || null }, overrideAccess: true })
    },
    // Ежедневная выгрузка отправляет пачками и помечает сделки только после ответа Метрики.
    markSent: async (row: PlanRow) => {
      await save(row.dealId, {
        counterId: row.counterId,
        goal: row.goal,
        identifier: row.value,
        sentAt: new Date().toISOString(),
        status: 'sent',
        error: null,
      })
    },
  }
}
