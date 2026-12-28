import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { resetSnapshotStore } from '../../src/lib/cms/snapshot.ts'

// The sitemap runs inside a Next request: these helpers come from the framework and
// their real modules refuse to run outside a request.
let host = 'avgst.ru'
mock.module('next/headers', { namedExports: { headers: async () => new Headers({ host }) } })
mock.module('next/navigation', { namedExports: { unstable_rethrow: () => {} } })
mock.module('next/server', { namedExports: { connection: async () => {} } })

const internals = React.__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
const CMS_ORIGIN = 'https://cms.example.test'
const FRESH_UPDATED_AT = '2026-12-17T12:28:00.000Z'

function project(updatedAt) {
  return {
    id: 'a-frame-52', slug: 'a-frame-52', name: 'A-frame 52', href: '/catalog/a-frame-52',
    imageUrl: '/catalog/a-frame-52/cover.jpg', technology: 'panel', series: 'a-frame',
    area: '52', areaValue: 52, floors: '1', floorsValue: 1, bedrooms: '2', bathrooms: '1',
    priceAmount: 1_000_000, about: [], exteriors: [], interiors: [], floorPlans: [], options: [],
    ...(updatedAt ? { updatedAt } : {}),
  }
}

// A data-cache entry created by `next: { revalidate: 30 }` is stale-while-revalidate:
// the request that finds it stale renders the body of the previous read while the
// refresh runs in the background. The mock returns that previous body for a cacheable
// read and the current CMS body for a read that opts out of the data cache.
function setup(t, { failLive = false } = {}) {
  const calls = []
  const savedFetch = globalThis.fetch
  const savedEnv = Object.fromEntries(['CMS_SITE_API_KEY', 'CMS_PUBLIC_URL', 'BROWSER_DIAGNOSTICS_FIXTURE_CATALOG'].map(key => [key, process.env[key]]))
  resetSnapshotStore()
  host = 'avgst.ru'
  process.env.CMS_SITE_API_KEY = 'test-key'
  process.env.CMS_PUBLIC_URL = CMS_ORIGIN
  delete process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    const cached = typeof init?.next?.revalidate === 'number' && init.next.revalidate > 0
    if (failLive && !cached) return { ok: false, status: 503 }
    return { ok: true, status: 200, json: async () => ({ items: [project(cached ? '2026-12-01T00:00:00.000Z' : FRESH_UPDATED_AT)] }) }
  }
  // One React cache dispatcher is one render: readCatalog and the render budget
  // memoize per request, exactly as they do on the stand.
  const roots = new Map()
  internals.A = { getCacheForType: create => { if (!roots.has(create)) roots.set(create, create()); return roots.get(create) } }
  t.after(() => {
    globalThis.fetch = savedFetch
    internals.A = null
    for (const [key, value] of Object.entries(savedEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value }
  })
  return calls
}

const catalogCalls = calls => calls.filter(call => call.url.startsWith(`${CMS_ORIGIN}/api/projects/catalog`))

test('the sitemap reports CMS updatedAt on the first request after a change', async t => {
  const calls = setup(t)
  const { default: sitemap } = await import('../../src/app/sitemap.ts')
  const entries = await sitemap()
  const card = entries.find(entry => entry.url === 'https://avgst.ru/catalog/a-frame-52')
  assert.ok(card, 'the catalog card is listed in the sitemap')
  assert.equal(card.lastModified, FRESH_UPDATED_AT)
  assert.equal(catalogCalls(calls).length, 1, 'one catalog read and no extra CMS requests')
})

test('the sitemap keeps cached cards without lastModified when the live CMS read fails', async t => {
  const calls = setup(t, { failLive: true })
  const { default: sitemap } = await import('../../src/app/sitemap.ts')
  const entries = await sitemap()
  const card = entries.find(entry => entry.url === 'https://avgst.ru/catalog/a-frame-52')
  assert.ok(card)
  assert.equal('lastModified' in card, false)
  const reads = catalogCalls(calls)
  assert.equal(reads.length, 2)
  assert.equal(reads[0].init.cache, 'no-store')
  assert.deepEqual(reads[1].init.next, { revalidate: 30, tags: ['projects', 'prices'] })
})

test('catalog pages keep the 30 s data-cache read', async t => {
  const calls = setup(t)
  const { CmsCatalogProvider } = await import('../../src/lib/catalog/cms-provider.ts')
  const { items } = await new CmsCatalogProvider().list({ siteCode: 'avgst' })
  assert.equal(items[0].slug, 'a-frame-52')
  const [call] = catalogCalls(calls)
  assert.deepEqual(call.init.next, { revalidate: 30, tags: ['projects', 'prices'] })
  assert.equal(call.init.cache, undefined)
})
