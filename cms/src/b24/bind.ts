import type { Payload } from 'payload'
import { b24Call } from './client'

// Битрикс присылает события только тому обработчику, который привязан токеном приложения.
// Вебхуком event.bind недоступен (403 WRONG_AUTH_TYPE).
export const dealEvent = 'ONCRMDEALADD'
// Смена стадии внутри воронки приходит обычным onCrmDealUpdate: отдельного события нет.
export const dealUpdateEvent = 'ONCRMDEALUPDATE'

function siteUrl() {
  return (process.env.CMS_PUBLIC_URL || 'https://cms.avgst.ru').replace(/\/+$/, '')
}

export function dealEventHandler() {
  return `${siteUrl()}/api/b24/event`
}

export function dealUpdateHandler() {
  return `${siteUrl()}/api/metrica/deal`
}

type Binding = { event?: string, handler?: string }

function bindings(result: unknown): Binding[] {
  if (Array.isArray(result)) return result as Binding[]
  // На части порталов event.get отдаёт объект вместо массива: пары всё равно видны в JSON.
  if (result && typeof result === 'object') {
    const found = JSON.stringify(result).match(/\{[^{}]*"event"[^{}]*"handler"[^{}]*\}/g) || []
    return found.map(item => JSON.parse(item) as Binding)
  }
  return []
}

function pair(binding: Binding) {
  return { event: String(binding.event || '').toUpperCase(), handler: String(binding.handler || '') }
}

function targets() {
  return [
    { event: dealEvent, handler: dealEventHandler() },
    { event: dealUpdateEvent, handler: dealUpdateHandler() },
  ]
}

// Привязка идемпотентна: уже привязанные пары не дублируются, недостающие добавляются.
export async function bindDealEvents(payload: Payload) {
  const existing = bindings(await b24Call(payload, 'event.get')).map(pair)
  const bound: string[] = []
  for (const target of targets()) {
    if (existing.some(binding => binding.event === target.event && binding.handler === target.handler)) continue
    await b24Call(payload, 'event.bind', target)
    bound.push(target.event)
  }
  const after = bindings(await b24Call(payload, 'event.get')).map(pair)
  return { bound: bound.length > 0, boundEvents: bound, events: after }
}
