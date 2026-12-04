// Сделки «Продажи» и «Продажи // Закрытые сделки» из Битрикс24 -> CRM-данные счётчика msk.avgst.ru.
// Ключ заказа = ID сделки, поэтому повторная загрузка той же стадии не создаёт новое событие.
// Запуск: node .github/scripts/metrika-msk-crm-sync.mjs [--hours=3] [--dry-run]

const COUNTER = '114086900'
const ROISTAT_PROJECT = '301529'
const CATEGORIES = [0, 85]
const FIELD_YM_UID = 'UF_CRM_DEAL_AMO_WHRFJKVPRXAQRYKJ'
const FIELD_YA_CID = 'UF_CRM_DCT_YA_CID'
const FIELD_ROISTAT = 'UF_CRM_ROISTAT'

const token = process.env.METRIKA_ACCESS_TOKEN
const webhook = process.env.BITRIX_WEBHOOK?.replace(/\/+$/, '')
const roistatKey = process.env.ROISTAT_KEY
if (!token || !webhook || !roistatKey) throw new Error('METRIKA_ACCESS_TOKEN, BITRIX_WEBHOOK, ROISTAT_KEY are required')

const hours = Number(process.argv.find(arg => arg.startsWith('--hours='))?.split('=')[1] ?? 3)
const dryRun = process.argv.includes('--dry-run')
const metrika = `https://api-metrika.yandex.net/cdp/api/v1/counter/${COUNTER}`

async function request(url, options, label) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) })
  const text = await response.text()
  if (!response.ok) throw new Error(`${label}: HTTP ${response.status} ${text.slice(0, 500)}`)
  return text ? JSON.parse(text) : {}
}

function bitrix(method, body) {
  return request(`${webhook}/${method}.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, `Bitrix ${method}`)
}

function chunks(items, size) {
  const result = []
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size))
  return result
}

// Битрикс отдаёт время в часовом поясе портала (Москва) — он же часовой пояс счётчика
const toMetrikaTime = value => value.slice(0, 19).replace('T', ' ')
const isClientId = value => /^\d{10,20}$/.test(String(value ?? '').trim())

async function loadDeals(since) {
  const deals = []
  let start = 0
  do {
    const page = await bitrix('crm.deal.list', {
      filter: { CATEGORY_ID: CATEGORIES, '>=DATE_MODIFY': since },
      select: ['ID', 'STAGE_ID', 'DATE_CREATE', 'DATE_MODIFY', 'CONTACT_ID', 'OPPORTUNITY', FIELD_YM_UID, FIELD_YA_CID, FIELD_ROISTAT],
      order: { ID: 'ASC' },
      start,
    })
    deals.push(...page.result)
    start = page.next
  } while (start)
  return deals
}

async function loadPhones(contactIds) {
  const phones = new Map()
  for (const ids of chunks(contactIds, 50)) {
    const page = await bitrix('crm.contact.list', { filter: { ID: ids }, select: ['ID', 'PHONE'] })
    for (const contact of page.result) {
      const list = (contact.PHONE ?? []).map(phone => phone.VALUE.replace(/\D/g, '').replace(/^8(\d{10})$/, '7$1')).filter(phone => phone.length >= 11)
      phones.set(String(contact.ID), list)
    }
  }
  return phones
}

async function loadRoistatClientIds(visitIds) {
  const clientIds = new Map()
  for (const ids of chunks(visitIds, 100)) {
    const page = await request(`https://cloud.roistat.com/api/v1/project/site/visit/list?project=${ROISTAT_PROJECT}`, {
      method: 'POST',
      headers: { 'Api-key': roistatKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: [{ field: 'id', operation: 'in', value: ids }], limit: ids.length }),
    }, 'Roistat visit/list')
    for (const visit of page.data ?? []) if (isClientId(visit.metrika_client_id)) clientIds.set(String(visit.id), visit.metrika_client_id)
  }
  return clientIds
}

function metrikaPost(path, body) {
  return request(`${metrika}${path}`, {
    method: 'POST',
    headers: { Authorization: `OAuth ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, `Metrika ${path}`)
}

// Стадии, сопоставленные в Метрике; сделки в остальных (например, «Дубль») не передаём
const mapped = new Set((await request(`${metrika}/schema/order_statuses`, { headers: { Authorization: `OAuth ${token}` } }, 'Metrika order_statuses'))
  .order_statuses.filter(status => status.type !== 'UNDEFINED').map(status => status.id))

const since = new Date(Date.now() - hours * 3600 * 1000).toISOString()
const deals = (await loadDeals(since)).filter(deal => mapped.has(`DL-${deal.STAGE_ID}`))
const contactIds = [...new Set(deals.map(deal => String(deal.CONTACT_ID ?? '')).filter(id => Number(id) > 0))]
const visitIds = [...new Set(deals.filter(deal => !isClientId(deal[FIELD_YM_UID]) && !isClientId(deal[FIELD_YA_CID]))
  .map(deal => String(deal[FIELD_ROISTAT] ?? '').trim()).filter(id => /^\d+$/.test(id)))]
const [phones, roistatClientIds] = await Promise.all([loadPhones(contactIds), loadRoistatClientIds(visitIds)])

// Один клиент Метрики на контакт Битрикса (или на сделку без контакта)
const contacts = new Map()
const orders = []
for (const deal of deals) {
  const contactId = Number(deal.CONTACT_ID) > 0 ? String(deal.CONTACT_ID) : ''
  const uniqId = contactId ? `C-${contactId}` : `D-${deal.ID}`
  const clientId = [deal[FIELD_YM_UID], deal[FIELD_YA_CID], roistatClientIds.get(String(deal[FIELD_ROISTAT] ?? '').trim())].find(isClientId)
  const contact = contacts.get(uniqId) ?? { uniq_id: uniqId, client_ids: [], phones: contactId ? phones.get(contactId) ?? [] : [] }
  if (clientId && !contact.client_ids.includes(Number(clientId))) contact.client_ids.push(Number(clientId))
  contacts.set(uniqId, contact)
  const revenue = Math.round(Number(deal.OPPORTUNITY) || 0)
  orders.push({
    id: String(deal.ID),
    client_uniq_id: uniqId,
    client_type: 'CONTACT',
    create_date_time: toMetrikaTime(deal.DATE_CREATE),
    update_date_time: toMetrikaTime(deal.DATE_MODIFY),
    order_status: `DL-${deal.STAGE_ID}`,
    ...(revenue > 0 ? { revenue, currency: 'RUB' } : {}),
  })
}

// Без ClientID и телефона Метрика не привяжет заказ к визиту
const linkable = [...contacts.values()].filter(contact => contact.client_ids.length || contact.phones.length)
const linkableIds = new Set(linkable.map(contact => contact.uniq_id))
const linkableOrders = orders.filter(order => linkableIds.has(order.client_uniq_id))

console.log(`Окно: ${hours} ч. Сделок: ${deals.length}, клиентов с ClientID/телефоном: ${linkable.length}, заказов к загрузке: ${linkableOrders.length}`)
if (dryRun) {
  console.log(JSON.stringify({ contacts: linkable.slice(0, 3), orders: linkableOrders.slice(0, 3) }, null, 2))
  process.exit(0)
}

// APPEND: новые ClientID и телефоны добавляются к ранее загруженным, а не заменяют их
for (const part of chunks(linkable, 500)) await metrikaPost('/data/contacts/json?merge_mode=APPEND', { contacts: part })
for (const part of chunks(linkableOrders, 500)) await metrikaPost('/data/orders/json?merge_mode=UPDATE', { orders: part })
console.log('Загружено')
