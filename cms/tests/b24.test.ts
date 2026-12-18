import assert from 'node:assert/strict'
import test from 'node:test'
import type { Payload, PayloadRequest } from 'payload'
import { seal, unseal } from '../src/automation/crypto'
import { avitoListing, handleDealAdded } from '../src/b24/deal'
import { b24BindEndpoint, b24EventEndpoint, b24EventGetEndpoint, b24OauthEndpoint, processEvent } from '../src/b24/endpoints'

process.env.PAYLOAD_SECRET = 'b24-unit-test-secret-at-least-32-chars'

const listing = 'https://www.avito.ru/nizhniy_novgorod/doma_dachi_kottedzhi/8340486818'

function stubFetch(results: Record<string, unknown>, fail: (call: { method: string, body: Record<string, unknown> }) => boolean = () => false, sequence: Record<string, unknown[]> = {}) {
  const calls: { method: string, body: Record<string, unknown> }[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const method = String(url).match(/rest\/(.+?)\.json$/)?.[1] || ''
    const call = { method, body: JSON.parse(String(init?.body)) }
    calls.push(call)
    const queue = sequence[method]
    const queued = queue?.length ? queue.shift() : results[method]
    return Response.json(fail(call) ? { error: 'FAIL' } : { result: queued ?? true })
  }) as typeof fetch
  return { calls, restore: () => { globalThis.fetch = original } }
}

function payloadWithTokens() {
  return {
    find: async () => ({ docs: [{ id: 1, accessToken: seal('access'), refreshToken: seal('refresh'), expiresAt: new Date(Date.now() + 3600_000).toISOString() }] }),
    logger: { info() {}, warn() {}, error() {} },
  } as unknown as never
}

function payloadWithStore() {
  const store: { id: number, accessToken?: string | null, refreshToken?: string | null, expiresAt?: string | null }[] = []
  const payload = {
    find: async () => ({ docs: store }),
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const doc = { id: 1, ...data }
      store.push(doc)
      return doc
    },
    update: async ({ data }: { data: Record<string, unknown> }) => {
      Object.assign(store[0], data)
      return store[0]
    },
    logger: { info() {}, error() {} },
  }
  return { store, payload: payload as unknown as Payload }
}

const eventRequest = (fields: Record<string, string>) => {
  const request = new Request('https://cms.test/api/b24/event', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) })
  return { url: request.url, headers: request.headers, body: request.body, payload: {} } as unknown as PayloadRequest
}

test('Avito listing URL is found in nested session history only when present', () => {
  assert.equal(avitoListing({ chat: [{ text: `Ссылка на объявление в Avito: ${listing}` }] }), listing)
  assert.equal(avitoListing({ chat: [{ text: 'Ссылка на объявление в Avito: https://www.avito.ru/111' }] }), 'https://www.avito.ru/111')
  assert.equal(avitoListing({ chat: [{ text: 'Здравствуйте!' }] }), '')
})

test('a deal from the Avito line moves to category 91 only for the target listing', async () => {
  const history = { message: { chat: [{ text: `Ссылка на объявление в Avito: ${listing}` }] }, hasNextPage: false }
  for (const [historyResult, moved] of [[history, true], [{ message: { chat: [{ text: 'Ссылка на объявление в Avito: https://www.avito.ru/999' }] }, hasNextPage: false }, false]] as const) {
    const { calls, restore } = stubFetch({
      'crm.deal.get': { SOURCE_ID: '17|AVITO', CONTACT_ID: 42 },
      'crm.activity.list': [{ ASSOCIATED_ENTITY_ID: 55 }],
      'imopenlines.session.history.get': historyResult,
    })
    try {
      await handleDealAdded(payloadWithTokens(), 700)
    } finally { restore() }
    const update = calls.find(call => call.method === 'crm.item.update')
    assert.equal(update ? (update.body.fields as { categoryId: number }).categoryId : null, moved ? 91 : null)
    if (update) {
      assert.equal(update.body.entityTypeId, 2)
      assert.equal(update.body.id, 700)
      assert.equal((update.body.fields as { stageId: string }).stageId, 'C91:NEW')
      assert.equal((update.body.fields as { assignedById: number }).assignedById, 199)
      const contactUpdate = calls.find(call => call.method === 'crm.item.update' && call.body.entityTypeId === 3)
      assert.equal(contactUpdate?.body.id, 42)
      assert.deepEqual(contactUpdate?.body.fields, { assignedById: 199 })
    }
  }
})

test('a failed contact update does not cancel the Avito deal move', async () => {
  const history = { message: { chat: [{ text: `Ссылка на объявление в Avito: ${listing}` }] }, hasNextPage: false }
  const { calls, restore } = stubFetch({
    'crm.deal.get': { SOURCE_ID: '17|AVITO', CONTACT_ID: 42 },
    'crm.activity.list': [{ ASSOCIATED_ENTITY_ID: 55 }],
    'imopenlines.session.history.get': history,
  }, call => call.body.entityTypeId === 3)
  let result: unknown
  try {
    result = await handleDealAdded(payloadWithTokens(), 700)
  } finally { restore() }
  assert.deepEqual(result, { moved: true })
  const dealUpdate = calls.find(call => call.method === 'crm.item.update' && call.body.entityTypeId === 2)
  assert.equal((dealUpdate?.body.fields as { assignedById: number }).assignedById, 199)
})

test('a listing on a later history page is paged to and moves the deal', async () => {
  const firstPage = { message: { chat: [{ text: 'Обращение перенаправлено по правилам очереди' }] }, nextId: 85851, nextDate: 1773224138, hasNextPage: true }
  const secondPage = { message: { chat: [{ text: `Ссылка на объявление в Avito: ${listing}[/URL]` }] }, nextId: null, nextDate: null, hasNextPage: false }
  const { calls, restore } = stubFetch({
    'crm.deal.get': { SOURCE_ID: '17|AVITO', CONTACT_ID: 42 },
    'crm.activity.list': [{ ASSOCIATED_ENTITY_ID: 55 }],
  }, () => false, { 'imopenlines.session.history.get': [firstPage, secondPage] })
  let result: unknown
  try { result = await handleDealAdded(payloadWithTokens(), 700) } finally { restore() }
  assert.deepEqual(result, { moved: true })
  const history = calls.filter(call => call.method === 'imopenlines.session.history.get')
  assert.equal(history.length, 2)
  assert.equal(history[0].body.LIMIT, 200)
  assert.equal(history[1].body.LAST_ID, 85851)
  assert.equal(history[1].body.LAST_DATE, 1773224138)
  const update = calls.find(call => call.method === 'crm.item.update' && call.body.entityTypeId === 2)
  assert.ok(update)
  assert.equal((update.body.fields as { categoryId: number }).categoryId, 91)
})

test('paging stops as soon as the listing is found', async () => {
  const { calls, restore } = stubFetch({
    'crm.deal.get': { SOURCE_ID: '17|AVITO' },
    'crm.activity.list': [{ ASSOCIATED_ENTITY_ID: 55 }],
  }, () => false, {
    'imopenlines.session.history.get': [{ message: { chat: [{ text: `Ссылка на объявление в Avito: ${listing}` }] }, nextId: 85851, nextDate: 1773224138, hasNextPage: true }],
  })
  try { await handleDealAdded(payloadWithTokens(), 700) } finally { restore() }
  assert.equal(calls.filter(call => call.method === 'imopenlines.session.history.get').length, 1)
  assert.ok(calls.some(call => call.method === 'crm.item.update'))
})

test('history is paged at most five times and a foreign listing is skipped', async () => {
  const pages = Array.from({ length: 6 }, (_, index) => ({
    message: { chat: [{ text: `Обращение перенаправлено по правилам очереди ${index}` }] },
    nextId: 85851 + index,
    nextDate: 1773224138 + index,
    hasNextPage: true,
  }))
  const { calls, restore } = stubFetch({
    'crm.deal.get': { SOURCE_ID: '17|AVITO' },
    'crm.activity.list': [{ ASSOCIATED_ENTITY_ID: 55 }],
  }, () => false, { 'imopenlines.session.history.get': pages })
  let result: unknown
  try { result = await handleDealAdded(payloadWithTokens(), 700) } finally { restore() }
  assert.deepEqual(result, { skipped: 'listing' })
  assert.equal(calls.filter(call => call.method === 'imopenlines.session.history.get').length, 5)
  assert.equal(calls.filter(call => call.method === 'crm.item.update').length, 0)
})

test('a deal from another source is left alone without reading activities', async () => {
  const { calls, restore } = stubFetch({ 'crm.deal.get': { SOURCE_ID: 'SELF' } })
  try { await handleDealAdded(payloadWithTokens(), 700) } finally { restore() }
  assert.deepEqual(calls.map(call => call.method), ['crm.deal.get'])
})

test('webhook and oauth guards answer before touching Bitrix', async () => {
  const unconfigured = await b24OauthEndpoint.handler({ url: 'https://cms.test/api/b24/oauth' } as PayloadRequest)
  assert.equal(unconfigured.status, 400)
  assert.match(await unconfigured.text(), /code/)

  const previous = { id: process.env.B24_CLIENT_ID, secret: process.env.B24_CLIENT_SECRET }
  delete process.env.B24_CLIENT_ID
  delete process.env.B24_CLIENT_SECRET
  try {
    const missingEnv = await b24OauthEndpoint.handler({ url: 'https://cms.test/api/b24/oauth?code=abc' } as PayloadRequest)
    assert.equal(missingEnv.status, 500)
    assert.match(await missingEnv.text(), /B24_CLIENT_ID/)
  } finally {
    if (previous.id !== undefined) process.env.B24_CLIENT_ID = previous.id
    if (previous.secret !== undefined) process.env.B24_CLIENT_SECRET = previous.secret
  }

  const event = eventRequest
  const foreign = await b24EventEndpoint.handler(event({ event: 'ONCRMDEALADD', 'auth[domain]': 'evil.bitrix24.ru', 'data[FIELDS][ID]': '700' }))
  assert.equal(foreign.status, 403)

  const accepted = await b24EventEndpoint.handler(event({ event: 'ONCRMDEALADD', 'auth[domain]': 'avgstroy.bitrix24.ru', 'data[FIELDS][ID]': '0' }))
  assert.equal(accepted.status, 200)
  assert.equal(await accepted.text(), 'OK')

  const browser = await b24EventGetEndpoint.handler({} as PayloadRequest)
  assert.equal(browser.status, 200)
  assert.equal(await browser.text(), 'OK')
})

test('installation callback stores sealed tokens and binds ONCRMDEALADD once', async () => {
  const { store, payload } = payloadWithStore()
  const { calls, restore } = stubFetch({ 'event.get': [], 'event.bind': true })
  try {
    await processEvent(payload, {
      event: 'ONAPPINSTALL',
      auth: { access_token: 'a1', refresh_token: 'r1', expires_in: 3600, domain: 'avgstroy.bitrix24.ru' },
    })
  } finally { restore() }
  assert.equal(store.length, 1)
  assert.notEqual(store[0].accessToken, 'a1')
  assert.equal(unseal(store[0].accessToken || ''), 'a1')
  assert.equal(unseal(store[0].refreshToken || ''), 'r1')
  assert.deepEqual(calls.map(call => call.method), ['event.get', 'event.bind', 'event.get'])
  assert.equal(calls[1].body.event, 'ONCRMDEALADD')
  assert.equal(calls[1].body.handler, 'https://cms.avgst.ru/api/b24/event')
})

test('installation callback with a foreign application token saves nothing', async () => {
  const previous = process.env.B24_APP_TOKEN
  process.env.B24_APP_TOKEN = 'right-token'
  try {
    const response = await b24EventEndpoint.handler(eventRequest({
      event: 'ONAPPINSTALL',
      'auth[domain]': 'avgstroy.bitrix24.ru',
      'auth[access_token]': 'a1',
      'auth[refresh_token]': 'r1',
      'auth[application_token]': 'wrong-token',
    }))
    assert.equal(response.status, 403)
  } finally {
    if (previous === undefined) delete process.env.B24_APP_TOKEN
    else process.env.B24_APP_TOKEN = previous
  }
})

test('manual bind is hidden without B24_SETUP_TOKEN and binds with it', async () => {
  const previous = process.env.B24_SETUP_TOKEN
  delete process.env.B24_SETUP_TOKEN
  try {
    const hidden = await b24BindEndpoint.handler({ headers: new Headers(), payload: {} } as unknown as PayloadRequest)
    assert.equal(hidden.status, 404)
    process.env.B24_SETUP_TOKEN = 'setup-secret'
    const { calls, restore } = stubFetch({ 'event.get': [], 'event.bind': true })
    try {
      const payload = payloadWithTokens()
      const denied = await b24BindEndpoint.handler({ headers: new Headers({ 'x-b24-setup': 'wrong' }), payload } as unknown as PayloadRequest)
      assert.equal(denied.status, 404)
      const allowed = await b24BindEndpoint.handler({ headers: new Headers({ 'x-b24-setup': 'setup-secret' }), payload } as unknown as PayloadRequest)
      assert.equal(allowed.status, 200)
      const result = await allowed.json() as { bound: boolean, handler: string, events: unknown[] }
      assert.equal(result.bound, true)
      assert.equal(result.handler, 'https://cms.avgst.ru/api/b24/event')
      assert.deepEqual(calls.map(call => call.method), ['event.get', 'event.bind', 'event.get'])
    } finally { restore() }
  } finally {
    if (previous === undefined) delete process.env.B24_SETUP_TOKEN
    else process.env.B24_SETUP_TOKEN = previous
  }
})
