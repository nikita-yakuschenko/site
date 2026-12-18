import type { Payload } from 'payload'
import { b24Call } from './client'

// Битрикс присылает ONCRMDEALADD только тому обработчику, который привязан токеном
// приложения. Вебхуком event.bind недоступен (403 WRONG_AUTH_TYPE).
export const dealEvent = 'ONCRMDEALADD'

export function dealEventHandler() {
  const base = (process.env.CMS_PUBLIC_URL || 'https://cms.avgst.ru').replace(/\/+$/, '')
  return `${base}/api/b24/event`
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
  return { event: String(binding.event || ''), handler: String(binding.handler || '') }
}

export async function bindDealEvent(payload: Payload) {
  const handler = dealEventHandler()
  const existing = bindings(await b24Call(payload, 'event.get'))
  const already = existing.some(binding => String(binding.event || '').toUpperCase() === dealEvent && binding.handler === handler)
  if (already) return { bound: false, handler, events: existing.map(pair) }
  await b24Call(payload, 'event.bind', { event: dealEvent, handler })
  const after = bindings(await b24Call(payload, 'event.get'))
  return { bound: true, handler, events: after.map(pair) }
}
