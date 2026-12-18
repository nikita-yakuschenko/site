import type { Payload } from 'payload'
import { b24Call } from './client'

export const avitoLineSourceId = '17|AVITO'
export const avitoCategoryId = 91
// Начальный этап воронки «Авито»: crm.item.update требует этап вместе с категорией.
export const avitoCategoryStage = 'C91:NEW'
// Владимир Лифанов — ответственный за сделки и контакты из воронки «Авито».
export const avitoResponsibleId = 199

export async function handleDealAdded(payload: Payload, dealId: number) {
  const deal = await b24Call<{ SOURCE_ID?: string, CONTACT_ID?: string | number }>(payload, 'crm.deal.get', { id: dealId })
  if (String(deal.SOURCE_ID || '') !== avitoLineSourceId) return { skipped: 'source' }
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
