import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { proxy } from '../../src/proxy.ts'
import { createDraftPreviewToken, draftPreviewRoute, DRAFT_PREVIEW_PATH, readDraftPreviewToken } from '../../src/lib/draft-preview-token.ts'

// Черновик открывается только по подписанной ссылке, без внешних запросов.
process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG = '1'
process.env.NODE_ENV = 'production'
process.env.CMS_PUBLIC_URL = 'https://cms.avgst.ru'
process.env.CMS_SITE_API_KEY = 'draft-preview-test-key-0123456789abcdef'
delete process.env.CMS_PREVIEW_SECRET

after(() => {
  delete process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG
  delete process.env.CMS_SITE_API_KEY
})

const request = (url) => proxy(new NextRequest(url, { headers: { host: 'avgst.ru' } }))

test('only local page paths can be previewed', () => {
  assert.equal(draftPreviewRoute('/manufacture'), '/manufacture')
  assert.equal(draftPreviewRoute('/'), '/')
  for (const value of ['https://evil.test', '//evil.test', '/x?y=1', '/x#y', '/x y', '/x\\y', DRAFT_PREVIEW_PATH, '', null]) {
    assert.equal(draftPreviewRoute(value), null, `путь ${String(value)} не должен приниматься`)
  }
})

test('a signed link keeps its route and expires', () => {
  const token = createDraftPreviewToken('/about', { now: 1_000_000, ttlMs: 60_000 })
  assert.ok(token)
  assert.deepEqual(readDraftPreviewToken(token, { now: 1_030_000 }), { route: '/about', exp: 1_060 })
  assert.equal(readDraftPreviewToken(token, { now: 1_060_000 }), null)
  assert.equal(readDraftPreviewToken(token, { env: { CMS_SITE_API_KEY: 'other-key-0123456789abcdef' }, now: 1_030_000 }), null)
  assert.equal(readDraftPreviewToken('forge', { now: 1_030_000 }), null)
  const [payload, mac] = token.split('.')
  const tampered = `${payload}.${mac[0] === 'A' ? 'B' : 'A'}${mac.slice(1)}`
  assert.equal(readDraftPreviewToken(tampered, { now: 1_030_000 }), null)
})

test('the proxy rewrites a signed link to the saved draft route only', async () => {
  const token = createDraftPreviewToken('/about')
  assert.ok(token)
  // Параметр route в адресе не участвует: маршрут берётся из подписи.
  const response = await request(`https://avgst.ru${DRAFT_PREVIEW_PATH}?token=${encodeURIComponent(token)}&route=/catalog`)
  assert.equal(response.headers.get('x-middleware-rewrite'), 'https://avgst.ru/about')
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal(response.headers.get('cache-control'), 'no-store')
})

test('a link without a valid signature does not open the preview route', async () => {
  for (const url of [`https://avgst.ru${DRAFT_PREVIEW_PATH}`, `https://avgst.ru${DRAFT_PREVIEW_PATH}?token=forge`]) {
    const response = await request(url)
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('x-middleware-rewrite'), null)
  }
})

test('public pages are untouched by the draft route', async () => {
  const response = await request('https://avgst.ru/about')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('x-middleware-rewrite'), null)
  assert.equal(response.headers.get('x-robots-tag'), null)
  assert.equal(response.headers.get('x-frame-options'), 'DENY')
})
