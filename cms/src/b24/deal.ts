import type { Payload } from 'payload'
import { b24Call } from './client'

export const avitoLineSourceId = '17|AVITO'
export const avitoCategoryId = 91
export const avitoListingId = '8340486818'
// Системное сообщение открытой линии: «Ссылка на объявление в Avito: <url>».
export const avitoListingMarker = 'Ссылка на объявление в Avito:'

// История сессии приходит вложенным JSON с разметкой сообщений, поэтому ищем ссылку
// в тексте целиком, а не по полям конкретной версии метода.
export function avitoListing(history: unknown) {
  const text = JSON.stringify(history ?? '')
  const match = text.match(/Ссылка на объявление в Avito:\s*([^\s"\\]+)/i)
  return match ? match[1] : ''
}

export async function handleDealAdded(payload: Payload, dealId: number) {
  const deal = await b24Call<{ SOURCE_ID?: string }>(payload, 'crm.deal.get', { id: dealId })
  if (String(deal.SOURCE_ID || '') !== avitoLineSourceId) return { skipped: 'source' }

  const activities = await b24Call<{ ASSOCIATED_ENTITY_ID?: string | number }[]>(payload, 'crm.activity.list', {
    filter: { OWNER_TYPE_ID: 2, OWNER_ID: dealId, PROVIDER_ID: 'IMOPENLINES_SESSION' },
    select: ['ID', 'ASSOCIATED_ENTITY_ID'],
  })
  for (const activity of Array.isArray(activities) ? activities : []) {
    const sessionId = Number(activity.ASSOCIATED_ENTITY_ID)
    if (!Number.isInteger(sessionId) || sessionId <= 0) continue
    const history = await b24Call(payload, 'imopenlines.session.history.get', { SESSION_ID: sessionId })
    if (!avitoListing(history).includes(avitoListingId)) continue
    await b24Call(payload, 'crm.deal.update', { id: dealId, fields: { CATEGORY_ID: avitoCategoryId } })
    return { moved: true }
  }
  return { skipped: 'listing' }
}
