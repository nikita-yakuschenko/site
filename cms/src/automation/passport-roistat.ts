import type { Payload } from 'payload'
import { settings } from './store'

export function passportRoistatOrder(
  records: { phone?: string; title?: string; creation_date?: string; order_id?: string }[],
  phone: string,
  title: string,
  submitted: number,
) {
  const digits = (value?: string) => String(value || '').replace(/\D/g, '').slice(-10)
  const orders = new Set<number>()
  for (const record of records) {
    if (record.title !== title || digits(record.phone) !== digits(phone)) continue
    const created = Date.parse(`${String(record.creation_date || '').replace(' ', 'T')}Z`)
    const order = String(record.order_id || '')
    if (Math.abs(created - submitted) <= 120_000 && /^[1-9]\d*$/.test(order)) orders.add(Number(order))
  }
  if (orders.size > 1) throw new Error('Roistat вернул несколько сделок по заявке на паспорт')
  return orders.values().next().value || 0
}

export async function findPassportDealInRoistat(payload: Payload, phone: string, title: string, submittedAt = '') {
  const submitted = Date.parse(submittedAt)
  if (!Number.isFinite(submitted) || !title) return null
  const saved = await settings(payload)
  const credential = saved.secret('roistatPassportLookup')
  if (!credential) return null
  const { project, key } = JSON.parse(credential) as { project: string; key: string }
  if (!/^\d+$/.test(project) || !key) throw new Error('Некорректная настройка поиска заявок в Roistat')
  const day = (offset: number) => new Date(submitted + offset).toISOString().slice(0, 10)
  const period = `${day(-120_000)}-${day(120_000)}`
  const lists = await Promise.all(['', '/duplicates'].map(async suffix => {
    const url = new URL('https://cloud.roistat.com/api/v1/project/proxy-leads' + suffix)
    url.search = new URLSearchParams({ project, period }).toString()
    const response = await fetch(url, { headers: { 'Api-key': key }, signal: AbortSignal.timeout(8000), redirect: 'error' })
    if (!response.ok) throw new Error(`Ошибка поиска заявки в Roistat (HTTP ${response.status})`)
    const result = await response.json()
    if (result.status !== 'success' || !Array.isArray(result.ProxyLeads)) throw new Error('Некорректный ответ Roistat')
    return result.ProxyLeads as Parameters<typeof passportRoistatOrder>[0]
  }))
  return passportRoistatOrder(lists.flat(), phone, title, submitted)
}
