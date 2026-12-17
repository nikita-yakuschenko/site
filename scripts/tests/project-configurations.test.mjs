import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveProjectConfigurations } from '../../src/lib/catalog/project-configurations.ts'
import { configurationTiers } from '../../src/lib/catalog/project-configurations-data.ts'
import { recordConfigurationOutcome } from '../../src/server/cms-request.ts'
import { resetSnapshotStore } from '../../src/lib/cms/snapshot.ts'

const id = '12345678-1234-1234-1234-123456789abc'
const secret = 'PRIVATE_SENTINEL'
const valid = { configurations: ['low', 'middle', 'high'].map((key, i) => ({ key, price: (i + 1) * 1000000 })), technologyBadge: 'panel', private: secret }
const keys = ['event', 'operation', 'requestId', 'route', 'pageRoute', 'slug', 'status', 'durationMs', 'outcome', 'resultKind', 'inputEmpty', 'buildId'].sort()

function setup(t) {
  resetSnapshotStore()
  const records = [], calls = []
  const fetch = globalThis.fetch, info = console.info, warn = console.warn, timeout = AbortSignal.timeout
  const env = Object.fromEntries(['CMS_SITE_API_KEY', 'CMS_PUBLIC_URL', 'APP_BUILD_ID', 'BROWSER_DIAGNOSTICS_FIXTURE_CATALOG', 'CMS_REQUEST_LOGS'].map(key => [key, process.env[key]]))
  process.env.CMS_SITE_API_KEY = secret
  process.env.CMS_PUBLIC_URL = `https://cms.example.test/${secret}`
  process.env.APP_BUILD_ID = 'a'.repeat(64)
  delete process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG
  delete process.env.CMS_REQUEST_LOGS
  console.info = console.warn = value => records.push(value)
  AbortSignal.timeout = ms => { assert.equal(ms, 2500); return new AbortController().signal }
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => valid } }
  t.after(() => {
    globalThis.fetch = fetch; console.info = info; console.warn = warn; AbortSignal.timeout = timeout
    for (const [key, value] of Object.entries(env)) { if (value === undefined) delete process.env[key]; else process.env[key] = value }
  })
  return { records, calls }
}

function record(records, outcome, status = 200) {
  assert.equal(records.length, 1)
  assert.ok(!records[0].includes(secret))
  assert.ok(Buffer.byteLength(records[0]) <= 768)
  const e = JSON.parse(records[0])
  assert.deepEqual(Object.keys(e).sort(), keys)
  assert.equal(e.event, 'cms.request'); assert.equal(e.operation, 'catalog.configurations')
  assert.equal(e.route, '/catalog/[slug]'); assert.equal(e.outcome, outcome); assert.equal(e.status, status)
  assert.equal(e.resultKind, outcome === 'success' ? 'tiers' : 'fallback-null')
  assert.ok(Number.isFinite(e.durationMs) && e.durationMs >= 0 && e.durationMs <= 60000)
  assert.match(e.requestId, /^[a-f0-9-]{36}$/i)
  return e
}

test('fast success preserves tiers, request correlation and original fetch options, without duplicate logs', async t => {
  const { records, calls } = setup(t)
  assert.deepEqual(await resolveProjectConfigurations('barnhouse-115', id, '/catalog/barnhouse-115?cmsPreview=1'), configurationTiers(valid.configurations, valid.technologyBadge))
  const e = record(records, 'success')
  assert.equal(e.requestId, id); assert.equal(e.slug, 'barnhouse-115'); assert.equal(e.inputEmpty, false)
  assert.equal(e.pageRoute, '/catalog/barnhouse-115')
  assert.equal(e.buildId, 'a'.repeat(64))
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, `${process.env.CMS_PUBLIC_URL}/api/projects/configurations?slug=barnhouse-115`)
  assert.deepEqual(Object.keys(calls[0].init).sort(), ['headers', 'next', 'signal'])
  assert.deepEqual(calls[0].init.next, { revalidate: 30, tags: ['projects', 'prices', 'blocks'] })
  assert.deepEqual(calls[0].init.headers, { Authorization: `Bearer ${secret}` })
})

test('missing key returns null with one record and no fetch', async t => {
  const { records, calls } = setup(t); delete process.env.CMS_SITE_API_KEY
  assert.equal(await resolveProjectConfigurations('barnhouse-115'), null)
  assert.equal(record(records, 'missing-key', null).inputEmpty, null); assert.equal(calls.length, 0)
})

for (const status of [401, 404, 503]) test(`HTTP ${status} returns null without reading body`, async t => {
  const { records } = setup(t)
  globalThis.fetch = async () => ({ ok: false, status, json() { assert.fail('non-OK body must not be read') } })
  assert.equal(await resolveProjectConfigurations('barnhouse-115', id), null)
  record(records, 'non-OK', status)
})

for (const [stage, error, outcome] of [
  ['fetch', new Error(secret), 'network'], ['fetch', secret, 'network'],
  ['fetch', Object.assign(new Error(secret), { name: 'TimeoutError' }), 'timeout'],
  ['json', Object.assign(new Error(secret), { name: 'AbortError' }), 'timeout'],
  ['json', new SyntaxError(secret), 'JSON'], ['json', new Error(secret), 'JSON'],
]) test(`${stage} failure classified ${outcome} without leaking exception`, async t => {
  const { records } = setup(t)
  globalThis.fetch = async () => { if (stage === 'fetch') throw error; return { ok: true, status: 200, json: async () => { throw error } } }
  assert.equal(await resolveProjectConfigurations('barnhouse-115', `${secret}\n`), null)
  record(records, outcome, stage === 'fetch' ? null : 200)
})

for (const [data, outcome, inputEmpty] of [
  [{ configurations: [], technologyBadge: 'panel' }, 'empty', true],
  [{}, 'transform', null], [null, 'transform', null],
  [{ configurations: [null] }, 'transform', false],
  [{ ...valid, configurations: valid.configurations.map(row => ({ ...row, price: -1 })) }, 'transform', false],
  [{ ...valid, sharedContent: {} }, 'transform', false],
]) test(`transform preserves null for ${JSON.stringify(data).slice(0, 45)}`, async t => {
  const { records } = setup(t)
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => data })
  assert.equal(await resolveProjectConfigurations('barnhouse-115', id), null)
  assert.equal(record(records, outcome).inputEmpty, inputEmpty)
})

test('fixture returns remain unchanged and never fetch or log', async t => {
  const { records, calls } = setup(t); process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG = '1'
  assert.equal((await resolveProjectConfigurations('barnhouse-115')).length, 3)
  assert.equal(await resolveProjectConfigurations('not-a-project'), null)
  assert.deepEqual(records, []); assert.deepEqual(calls, [])
})

test('malicious and oversized fields are replaced, not clipped or serialized', t => {
  const { records } = setup(t); process.env.APP_BUILD_ID = secret
  recordConfigurationOutcome(`${secret}?token=${secret}`, secret, 'network', 900, Infinity, null)
  const e = record(records, 'network', null)
  assert.equal(e.slug, 'unknown'); assert.equal(e.buildId, 'unknown'); assert.equal(e.durationMs, 0); assert.equal(e.pageRoute, null)
  records.length = 0
  recordConfigurationOutcome('a'.repeat(121), undefined, 'missing-key', null, -1, null)
  assert.equal(record(records, 'missing-key', null).slug, 'unknown')
})

test('telemetry sink failure cannot change successful resolver return', async t => {
  setup(t); console.info = () => { throw new Error(secret) }
  assert.equal((await resolveProjectConfigurations('barnhouse-115')).length, 3)
})

test('success logging is unconditional and duration is bounded without changing data', async t => {
  const { records } = setup(t)
  process.env.CMS_REQUEST_LOGS = 'all'
  assert.equal((await resolveProjectConfigurations('barnhouse-115')).length, 3)
  record(records, 'success')
  records.length = 0
  recordConfigurationOutcome('a'.repeat(120), id, 'success', 200, 90000, false)
  const e = record(records, 'success')
  assert.equal(e.durationMs, 60000); assert.equal(e.slug.length, 120)
})
