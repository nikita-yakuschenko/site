import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { CMSUnavailableError } from '../../src/server/cms-request.ts'
import { readSnapshot, rememberSnapshot, recallSnapshot, resetSnapshotStore, reportCMSFallback, snapshotStoreSize, SNAPSHOT_MAX_ENTRIES } from '../../src/lib/cms/snapshot.ts'
import { resolveProjectPlans } from '../../src/lib/catalog/project-plans.ts'
import { failProjectCard } from '../../src/lib/catalog/project-card-error.ts'
import { readProjectReactions } from '../../src/lib/reactions.ts'

const internals = React.__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

// Next gives every render its own React cache dispatcher; one here is one render.
function render(t) {
  const roots = new Map()
  internals.A = { getCacheForType: create => {
    if (!roots.has(create)) roots.set(create, create())
    return roots.get(create)
  } }
  t.after(() => { internals.A = null })
}

function env(t, values) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]))
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
}

function clock(t, start = 1_000_000) {
  const original = Date.now
  let now = start
  Date.now = () => now
  t.after(() => { Date.now = original })
  return { advance: ms => { now += ms } }
}

function logs(t, method = 'warn') {
  const records = []
  const original = console[method]
  console[method] = value => records.push(value)
  t.after(() => { console[method] = original })
  return records
}

function events(records, name) {
  return records.map(value => JSON.parse(value)).filter(event => event.event === name)
}

function fetchMock(t, handler) {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => { calls.push(String(url)); return handler(String(url), init) }
  t.after(() => { globalThis.fetch = original })
  return calls
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

test('a snapshot is served whole with prices within its lifetime and not served after it', async t => {
  resetSnapshotStore()
  env(t, { CMS_CATALOG_STALE_MAX_MS: '3600000' })
  const time = clock(t)
  const records = logs(t)
  render(t)

  const catalog = [{
    slug: 'barnhouse-115', name: 'Барнхаус', priceAmount: 3_650_000,
    regionalPrices: { nn: 3_650_000, msk: 3_900_000 },
    regionalSpecialPrices: { nn: 3_400_000, msk: 3_650_000 },
    readyHome: { salePrice: 10_000_000 },
  }]
  await readSnapshot('catalog', 'all', async () => catalog)

  time.advance(5_000)
  const fresh = await readSnapshot('catalog', 'all', async () => { throw new CMSUnavailableError('catalog', 'network') })
  assert.deepEqual(fresh, catalog)
  assert.deepEqual(fresh[0].regionalPrices, { nn: 3_650_000, msk: 3_900_000 })
  assert.deepEqual(fresh[0].regionalSpecialPrices, { nn: 3_400_000, msk: 3_650_000 })
  assert.equal(fresh[0].priceAmount, 3_650_000)
  const freshLine = events(records, 'cms.fallback').at(-1)
  assert.equal(freshLine.reason, 'network')
  assert.equal(freshLine.ageMs, 5_000)
  assert.equal('pricesHidden' in freshLine, false)

  time.advance(3_600_001)
  const failure = new CMSUnavailableError('catalog', 'timeout')
  // The snapshot store itself never throws: the caller sees the ordinary read error.
  await assert.rejects(
    () => readSnapshot('catalog', 'all', async () => { throw failure }),
    error => error === failure,
  )
  const staleLine = events(records, 'cms.fallback').at(-1)
  assert.equal(staleLine.reason, 'stale')
  assert.ok(staleLine.ageMs > 3_600_000)
  assert.equal('pricesHidden' in staleLine, false)

  // With a caller fallback the expired snapshot yields the fallback, never its content.
  assert.equal(await readSnapshot('catalog', 'all', async () => { throw failure }, () => null), null)
})

test('a project read follows the same lifetime rule and is not served after it', async t => {
  resetSnapshotStore()
  env(t, { CMS_SITE_API_KEY: 'snapshot-test-key', CMS_PUBLIC_URL: 'https://cms.example.test', CMS_CATALOG_STALE_MAX_MS: '60000' })
  const time = clock(t)
  const records = logs(t)
  render(t)

  const variants = [{ label: 'Одноэтажный', floors: [{ label: '1 этаж', image: '/plan.png', rooms: [{ name: 'Гостиная', area: '20' }] }] }]
  let online = true
  fetchMock(t, () => online
    ? json({ variants })
    : json({ error: 'downstream' }, 503))

  assert.deepEqual(await resolveProjectPlans('barnhouse-115'), variants)
  assert.deepEqual(await resolveProjectPlans('barnhouse-115'), variants)

  online = false
  time.advance(30_000)
  assert.deepEqual(await resolveProjectPlans('barnhouse-115'), variants)
  const freshLine = events(records, 'cms.fallback').at(-1)
  assert.equal(freshLine.reason, 'non-OK')
  assert.equal('pricesHidden' in freshLine, false)

  time.advance(60_000)
  assert.equal(await resolveProjectPlans('barnhouse-115'), null)
  const staleLine = events(records, 'cms.fallback').at(-1)
  assert.equal(staleLine.reason, 'stale')
  assert.ok(staleLine.ageMs > 60_000)
})

test('catalog keys of different operations and slugs do not mix', async t => {
  resetSnapshotStore()
  render(t)
  await readSnapshot('plans', 'one', async () => ['one'])
  await readSnapshot('catalog', 'one', async () => ['catalog-one'])

  assert.deepEqual(await readSnapshot('plans', 'one', async () => { throw new CMSUnavailableError('plans', 'network') }, () => null), ['one'])
  assert.deepEqual(await readSnapshot('catalog', 'one', async () => { throw new CMSUnavailableError('catalog', 'network') }, () => null), ['catalog-one'])
  assert.equal(await readSnapshot('plans', 'two', async () => { throw new CMSUnavailableError('plans', 'network') }, () => null), null)
})

test('no-store reactions are never snapshotted', async t => {
  resetSnapshotStore()
  env(t, { CMS_SITE_API_KEY: 'snapshot-test-key', CMS_PUBLIC_URL: 'https://cms.example.test' })
  render(t)
  let online = true
  fetchMock(t, () => online
    ? json({ likes: 7, shares: 2, liked: false })
    : json({}, 503))

  assert.deepEqual(await readProjectReactions('barnhouse-115'), { likes: 7, shares: 2, liked: false })
  assert.equal(snapshotStoreSize().entries, 0)

  online = false
  assert.deepEqual(await readProjectReactions('barnhouse-115'), { likes: 0, shares: 0, liked: false })
  assert.equal(snapshotStoreSize().entries, 0)
})

test('cold start fails honestly, then a saved value survives later failures, and a restart clears it', async t => {
  resetSnapshotStore()
  render(t)
  const failing = async () => { throw new CMSUnavailableError('catalog', 'network') }

  await assert.rejects(() => readSnapshot('catalog', 'all', failing), error => error instanceof CMSUnavailableError)
  assert.equal(await readSnapshot('catalog', 'all', failing, () => null), null)

  assert.deepEqual(await readSnapshot('catalog', 'all', async () => ['saved']), ['saved'])
  assert.deepEqual(await readSnapshot('catalog', 'all', failing), ['saved'])

  // A process restart has no module state.
  resetSnapshotStore()
  assert.equal(recallSnapshot('catalog', 'all'), undefined)
  await assert.rejects(() => readSnapshot('catalog', 'all', failing), error => error instanceof CMSUnavailableError)
})

test('the entry count limit evicts the least recently read entry and logs the batch once', async t => {
  resetSnapshotStore()
  const time = clock(t)
  const infos = logs(t, 'info')
  render(t)

  // 1024 / 9 ~ 113 project cards fit; the first write past the count evicts the oldest.
  for (let index = 0; index < SNAPSHOT_MAX_ENTRIES + 10; index += 1) rememberSnapshot('content', `key-${index}`, { index })
  const size = snapshotStoreSize()
  assert.equal(size.entries, 1024)
  assert.equal(size.evicted, 10)
  assert.equal(recallSnapshot('content', 'key-0'), undefined)
  assert.ok(recallSnapshot('content', `key-${SNAPSHOT_MAX_ENTRIES + 9}`))

  await delay(1100)
  const first = events(infos, 'cms.snapshot')
  assert.equal(first.length, 1)
  assert.equal(first[0].evicted, 10)
  assert.equal(first[0].entries, 1024)

  // The next minute accumulates a new batch instead of logging every eviction.
  time.advance(61_000)
  for (let index = SNAPSHOT_MAX_ENTRIES + 10; index < SNAPSHOT_MAX_ENTRIES + 20; index += 1) rememberSnapshot('content', `key-${index}`, { index })
  assert.equal(events(infos, 'cms.snapshot').length, 1)
  await delay(1100)
  assert.equal(events(infos, 'cms.snapshot').at(-1).evicted, 10)
  t.after(() => resetSnapshotStore())
})

test('reading an entry refreshes its recency, so it outlives an untouched neighbour', async t => {
  resetSnapshotStore()
  render(t)

  for (let index = 0; index < SNAPSHOT_MAX_ENTRIES; index += 1) rememberSnapshot('content', `key-${index}`, { index })
  // A read is a use: key-0 moves to the newest position instead of being the first out.
  assert.ok(recallSnapshot('content', 'key-0'))
  rememberSnapshot('content', 'key-new', { index: -1 })

  assert.ok(recallSnapshot('content', 'key-0'))
  assert.equal(recallSnapshot('content', 'key-1'), undefined)
  assert.ok(recallSnapshot('content', 'key-new'))
  assert.equal(snapshotStoreSize().entries, SNAPSHOT_MAX_ENTRIES)
  t.after(() => resetSnapshotStore())
})

test('the byte limit evicts by size and applies the env value', async t => {
  resetSnapshotStore()
  env(t, { CMS_SNAPSHOT_MAX_BYTES: String(4 * 1024 * 1024) })
  render(t)
  const threeMb = 'x'.repeat(3 * 1024 * 1024)

  rememberSnapshot('content', 'first', threeMb)
  assert.equal(snapshotStoreSize().entries, 1)
  rememberSnapshot('content', 'second', threeMb)
  const size = snapshotStoreSize()
  assert.equal(size.entries, 1)
  assert.equal(recallSnapshot('content', 'first'), undefined)
  assert.ok(recallSnapshot('content', 'second'))
  t.after(() => resetSnapshotStore())
})

test('one oversized entry is stored alone, an absurd one is rejected without dropping the previous', async t => {
  resetSnapshotStore()
  env(t, { CMS_SNAPSHOT_MAX_BYTES: String(4 * 1024 * 1024) })
  render(t)
  const records = logs(t)
  const fiveMb = 'x'.repeat(5 * 1024 * 1024)

  rememberSnapshot('content', 'small', 'keep')
  rememberSnapshot('content', 'huge', fiveMb)
  assert.equal(snapshotStoreSize().entries, 1)
  assert.ok(recallSnapshot('content', 'huge'))
  assert.equal(recallSnapshot('content', 'small'), undefined)
  const stored = records.filter(line => line.includes('stored alone'))
  assert.equal(stored.length, 1)

  // Same warning is throttled for a minute per key.
  rememberSnapshot('content', 'huge', fiveMb)
  assert.equal(records.filter(line => line.includes('stored alone')).length, 1)

  const absurdSize = 17 * 1024 * 1024
  const absurd = 'y'.repeat(absurdSize)
  rememberSnapshot('content', 'absurd', absurd)
  assert.ok(recallSnapshot('content', 'huge'))
  assert.equal(recallSnapshot('content', 'absurd'), undefined)
  assert.equal(snapshotStoreSize().entries, 1)
  const rejected = records.filter(line => line.includes('not stored'))
  assert.equal(rejected.length, 1)
  assert.ok(rejected[0].includes('absurd') && rejected[0].includes(String(absurdSize + 2)))
  t.after(() => resetSnapshotStore())
})

test('invalid snapshot env values warn with the name and value, then use defaults', async t => {
  resetSnapshotStore()
  render(t)
  const records = logs(t)
  env(t, { CMS_SNAPSHOT_MAX_BYTES: 'garbage', CMS_CATALOG_STALE_MAX_MS: '1' })

  rememberSnapshot('content', 'key', 'value')
  recallSnapshot('content', 'key')
  assert.equal(records.filter(line => line.includes('CMS_SNAPSHOT_MAX_BYTES=garbage')).length, 1)
  // The default is 48 MB (50331648), the value the container-memory check settled on.
  assert.ok(records.some(line => line.includes('CMS_SNAPSHOT_MAX_BYTES=garbage') && line.includes('using 50331648')))
  assert.equal(records.filter(line => line.includes('CMS_CATALOG_STALE_MAX_MS=1')).length, 1)
  assert.equal(snapshotStoreSize().entries, 1)
  t.after(() => resetSnapshotStore())
})

test('an unavailable CMS on a project card throws an error instead of turning the page into a 404', async t => {
  resetSnapshotStore()
  render(t)
  const records = logs(t)
  const error = new CMSUnavailableError('catalog', 'network')

  await assert.rejects(() => failProjectCard('barnhouse-115', error), raised => raised === error)
  // Metadata and the page body both fail for the same live card; one line is enough.
  await assert.rejects(() => failProjectCard('barnhouse-115', error), raised => raised === error)

  const fallback = events(records, 'cms.fallback')
  assert.equal(fallback.length, 1)
  assert.equal(fallback[0].operation, 'catalog')
  assert.equal(fallback[0].reason, 'network')
  assert.equal('pricesHidden' in fallback[0], false)
})

test('the project page reports a fallback once per render without a snapshot', async t => {
  resetSnapshotStore()
  render(t)
  const records = logs(t)
  const error = new CMSUnavailableError('catalog', 'network')

  await reportCMSFallback('catalog', 'barnhouse-115', error)
  await reportCMSFallback('catalog', 'barnhouse-115', error)

  const fallback = events(records, 'cms.fallback')
  assert.equal(fallback.length, 1)
  assert.equal(fallback[0].operation, 'catalog')
  assert.equal(fallback[0].reason, 'network')
  assert.equal('pricesHidden' in fallback[0], false)
  assert.equal(fallback[0].route, '/other')
})
