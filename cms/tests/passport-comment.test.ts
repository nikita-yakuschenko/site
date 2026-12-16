import test from 'node:test'
import assert from 'node:assert/strict'
import { dealMatchesPassport, findPassportDealByProject, passportCommentText } from '../src/automation/passport-comment'
import { passportRoistatOrder } from '../src/automation/passport-roistat'

test('текст комментария просит менеджера отправить паспорт', () => {
  const text = passportCommentText({ projectName: 'Барнхаус', phone: '+79990000000', channel: 'whatsapp' })
  assert.match(text, /Паспорт проекта «Барнхаус»/)
  assert.match(text, /WhatsApp/)
  assert.match(text, /\+79990000000/)
  assert.match(text, /отправьте клиенту сами/i)
})

test('сделка паспорта отбирается по заголовку и дате', () => {
  const since = '2026-11-13T10:00:00+03:00'
  assert.equal(dealMatchesPassport({ TITLE: 'Посетитель направил запрос на получение паспорта проекта Барнхаус', DATE_CREATE: '2026-11-13T12:00:00+03:00' }, 'Посетитель направил запрос на получение паспорта проекта Барнхаус', since), true)
  assert.equal(dealMatchesPassport({ TITLE: 'Другая сделка', DATE_CREATE: '2026-11-13T12:00:00+03:00' }, 'Посетитель направил запрос на получение паспорта проекта Барнхаус', since), false)
  assert.equal(dealMatchesPassport({ TITLE: 'Запрос паспорта проекта', DATE_CREATE: '2026-11-12T09:00:00+03:00' }, 'x', since), false)
})

test('находит переименованную сделку по контакту, проекту и времени заявки', async () => {
  const match = { ID: 21, TITLE: 'Заявка с сайта — Барнхаус 115', CONTACT_ID: 10, DATE_CREATE: '2026-11-30T15:18:00+03:00' }
  const deals: Record<string, unknown>[] = [
    { ...match, ID: 22, TITLE: 'Заявка с сайта — Барнхаус 1150' },
    { ...match, ID: 23, CONTACT_ID: 11 },
    { ...match, ID: 24, DATE_CREATE: '2026-11-30T15:05:00+03:00' },
    match,
  ]
  const api = { call: async <T>(method: string) => (method === 'crm.duplicate.findbycomm' ? { CONTACT: [10] } : deals) as T }
  const submittedAt = '2026-11-30T12:17:45Z'
  assert.equal(await findPassportDealByProject(api, '+79990000000', 'Барнхаус 115', submittedAt), 21)
  deals[3] = { ...match, TITLE: 'Заявка с сайта', COMMENTS: 'Запрос паспорта проекта «Барнхаус 115»', DATE_CREATE: '2026-11-30T15:05:00+03:00' }
  assert.equal(await findPassportDealByProject(api, '+79990000000', 'Барнхаус 115', submittedAt), 21)
  deals.push({ ...match, ID: 25 })
  await assert.rejects(findPassportDealByProject(api, '+79990000000', 'Барнхаус 115', submittedAt), /несколько сделок/)
})

test('находит исходную сделку по записи о дубле в Roistat', () => {
  const duplicate = { phone: '79990000000', title: 'Запрос паспорта проекта', creation_date: '2026-11-30 12:28:04', order_id: '375439' }
  const submitted = Date.parse('2026-11-30T12:28:03Z')
  assert.equal(passportRoistatOrder([
    { ...duplicate, title: 'Другой проект', order_id: '375440' },
    { ...duplicate, creation_date: '2026-11-30 12:17:00', order_id: '375441' },
    duplicate,
    duplicate,
  ], '+7 999 000-00-00', duplicate.title, submitted), 375439)
  assert.throws(() => passportRoistatOrder([duplicate, { ...duplicate, order_id: '375442' }], duplicate.phone, duplicate.title, submitted), /несколько сделок/)
})
