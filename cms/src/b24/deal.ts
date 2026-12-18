import type { Payload } from 'payload'
import { b24Call } from './client'

export const avitoLineSourceId = '17|AVITO'
export const avitoCategoryId = 91
// Начальный этап воронки «Авито»: crm.item.update требует этап вместе с категорией.
export const avitoCategoryStage = 'C91:NEW'
export const avitoListingId = '8340486818'
// Владимир Лифанов — ответственный за сделки и контакты из воронки «Авито».
export const avitoResponsibleId = 199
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
  const deal = await b24Call<{ SOURCE_ID?: string, CONTACT_ID?: string | number }>(payload, 'crm.deal.get', { id: dealId })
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
    // crm.deal.update не переносит сделку: CATEGORY_ID там immutable. crm.item.update — переносит.
    await b24Call(payload, 'crm.item.update', { entityTypeId: 2, id: dealId, fields: { categoryId: avitoCategoryId, stageId: avitoCategoryStage, assignedById: avitoResponsibleId } })
    const contactId = Number(deal.CONTACT_ID)
    if (Number.isInteger(contactId) && contactId > 0) {
      // Контакт не должен отменять перевод сделки: сбой только логируем.
      try {
        await b24Call(payload, 'crm.item.update', { entityTypeId: 3, id: contactId, fields: { assignedById: avitoResponsibleId } })
      } catch (error) {
        payload.logger.warn({ err: error, contactId }, 'Не удалось назначить ответственного на контакт сделки из Авито')
      }
    }
    return { moved: true }
  }
  return { skipped: 'listing' }
}
