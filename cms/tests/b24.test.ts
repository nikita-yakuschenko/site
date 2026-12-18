import assert from 'node:assert/strict'
import test from 'node:test'
import type { PayloadRequest } from 'payload'
import { seal } from '../src/automation/crypto'
import { avitoListing, handleDealAdded } from '../src/b24/deal'
import { b24EventEndpoint, b24OauthEndpoint } from '../src/b24/endpoints'

process.env.PAYLOAD_SECRET = 'b24-unit-test-secret-at-least-32-chars'

const listing = 'https://www.avito.ru/nizhniy_novgorod/doma_dachi_kottedzhi/8340486818'

function stubFetch(results: Record<string, unknown>) {
  const calls: { method: string, body: Record<string, unknown> }[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const method = String(url).match(/rest\/(.+?)\.json$/)?.[1] || ''
    calls.push({ method, body: JSON.parse(String(init?.body)) })
    return Response.json({ result: results[method] ?? true })
  }) as typeof fetch
  return { calls, restore: () => { globalThis.fetch = original } }
}

function payloadWithTokens() {
  return {
    find: async () => ({ docs: [{ id: 1, accessToken: seal('access'), refreshToken: seal('refresh'), expiresAt: new Date(Date.now() + 3600_000).toISOString() }] }),
  } as unknown as never
}

test('Avito listing URL is found in nested session history only when present', () => {
  assert.equal(avitoListing({ chat: [{ text: `Ссылка на объявление в Avito: ${listing}` }] }), listing)
  assert.equal(avitoListing({ chat: [{ text: 'Ссылка на объявление в Avito: https://www.avito.ru/111' }] }), 'https://www.avito.ru/111')
  assert.equal(avitoListing({ chat: [{ text: 'Здравствуйте!' }] }), '')
})

test('a deal from the Avito line moves to category 91 only for the target listing', async () => {
  const history = { chat: [{ text: `Ссылка на объявление в Avito: ${listing}` }] }
  for (const [historyResult, moved] of [[history, true], [{ chat: [{ text: 'Ссылка на объявление в Avito: https://www.avito.ru/999' }] }, false]] as const) {
    const { calls, restore } = stubFetch({
      'crm.deal.get': { SOURCE_ID: '17|AVITO' },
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
    }
  }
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

  const event = (fields: Record<string, string>) => {
    const request = new Request('https://cms.test/api/b24/event', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) })
    return { url: request.url, headers: request.headers, body: request.body, payload: {} } as unknown as PayloadRequest
  }
  const foreign = await b24EventEndpoint.handler(event({ event: 'ONCRMDEALADD', 'auth[domain]': 'evil.bitrix24.ru', 'data[FIELDS][ID]': '700' }))
  assert.equal(foreign.status, 403)

  const accepted = await b24EventEndpoint.handler(event({ event: 'ONCRMDEALADD', 'auth[domain]': 'avgstroy.bitrix24.ru', 'data[FIELDS][ID]': '0' }))
  assert.equal(accepted.status, 200)
  assert.equal(await accepted.text(), 'OK')
})
