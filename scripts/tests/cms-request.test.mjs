import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { CMSUnavailableError, decodeCatalog, decodeObject, recordCMSFailure, requestCMSJSON, routeTemplate, safePageRoute } from '../../src/server/cms-request.ts'

async function server(t, handler) {
  const app = http.createServer(handler)
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve))
  t.after(() => { app.closeAllConnections(); return new Promise(resolve => app.close(resolve)) })
  return `http://127.0.0.1:${app.address().port}`
}

function logs(t) {
  const records = []
  const warn = console.warn, info = console.info
  console.warn = console.info = value => records.push(value)
  t.after(() => { console.warn = warn; console.info = info })
  return records
}

test('successful empty catalog is data, with bounded structured timing and no payload in logs', async t => {
  const records = logs(t), previous = process.env.CMS_REQUEST_LOGS
  process.env.CMS_REQUEST_LOGS = 'all'
  t.after(() => { if (previous === undefined) delete process.env.CMS_REQUEST_LOGS; else process.env.CMS_REQUEST_LOGS = previous })
  const origin = await server(t, (_req, res) => { res.setHeader('Content-Type', 'application/json'); res.end('{"items":[],"private":"never-log-this"}') })
  const value = await requestCMSJSON('catalog', origin + '/catalog?token=never-log-this', { next: { revalidate: 60 }, headers: { Authorization: 'Bearer never-log-this' } }, data => decodeObject(data).items, { route: '/catalog/private-slug?email=private', requestId: 'malicious\nnever-log-this' })
  assert.deepEqual(value, [])
  assert.equal(records.length, 1)
  const event = JSON.parse(records[0])
  assert.equal(event.outcome, 'ok')
  assert.equal(event.cachePolicy, 60)
  assert.equal(event.route, '/catalog/[slug]')
  assert.equal(event.pageRoute, '/catalog/private-slug')
  assert.deepEqual(Object.keys(event).sort(), ['buildId', 'cachePolicy', 'deduplicated', 'durationMs', 'event', 'operation', 'outcome', 'pageRoute', 'queueMs', 'requestId', 'route', 'status', 'waitedSemaphore'])
  assert.match(event.requestId, /^[a-f0-9-]{36}$/)
  assert.ok(event.durationMs >= 0)
  assert.ok(!records.join('').includes('never-log-this'))
  assert.ok(!records.join('').includes('email=private'))
})

test('cms.request keeps the route template and adds the real pathname', t => {
  const records = logs(t)
  for (const [route, template, pageRoute] of [
    ['/catalog/barnhouse-79', '/catalog/[slug]', '/catalog/barnhouse-79'],
    ['/catalog/barnhouse-79?utm_source=mail', '/catalog/[slug]', '/catalog/barnhouse-79'],
    ['/journal/x', '/other', '/journal/x'],
    ['/', '/', '/'],
  ]) {
    recordCMSFailure('content', 'timeout', { route })
    const event = JSON.parse(records.at(-1))
    assert.deepEqual(Object.keys(event).sort(), ['buildId', 'event', 'operation', 'outcome', 'pageRoute', 'requestId', 'route'])
    assert.equal(event.route, template)
    assert.equal(event.pageRoute, pageRoute)
  }
  for (const route of [undefined, '', '/catalog/%D0%B4%D0%BE%D0%BC', '/catalog/x y', '/catalog/x\n', '/' + 'a'.repeat(200)]) {
    recordCMSFailure('content', 'timeout', route === undefined ? {} : { route })
    assert.equal(JSON.parse(records.at(-1)).pageRoute, null)
  }
  assert.equal(safePageRoute('/' + 'a'.repeat(199)), '/' + 'a'.repeat(199))
})

for (const status of [401, 503]) test(`HTTP ${status} cannot become an empty successful catalog`, async t => {
  const records = logs(t)
  const origin = await server(t, (_req, res) => { res.writeHead(status); res.end('secret-upstream-body') })
  await assert.rejects(requestCMSJSON('catalog', origin, {}, decodeObject), error => error instanceof CMSUnavailableError && error.reason === 'http' && error.upstreamStatus === status && !error.message.includes('secret'))
  assert.equal(JSON.parse(records[0]).outcome, 'http')
  assert.ok(!records.join('').includes('secret-upstream-body'))
})

test('invalid JSON and a missing items array are invalid responses, not empty data', async t => {
  logs(t)
  const origin = await server(t, (req, res) => res.end(req.url === '/json' ? 'sensitive-invalid-json' : '{"other":[]}'))
  for (const endpoint of ['/json', '/shape']) await assert.rejects(requestCMSJSON('catalog', origin + endpoint, {}, data => {
    const value = decodeObject(data)
    if (!Array.isArray(value.items)) throw new Error('Invalid catalog')
    return value.items
  }), error => error instanceof CMSUnavailableError && error.reason === 'invalid-response')
})

test('invalid catalog records cannot escape validation into the root shell', () => {
  assert.deepEqual(decodeCatalog({ items: [] }), [])
  for (const items of [[null], [{}], [{ id: 'incomplete' }]]) assert.throws(() => decodeCatalog({ items }))
})

test('timeouts are classified without exposing the fetch error or URL', async t => {
  const records = logs(t)
  const origin = await server(t, () => {})
  await assert.rejects(requestCMSJSON('catalog', origin, { signal: AbortSignal.timeout(30) }, decodeObject), error => error instanceof CMSUnavailableError && error.reason === 'timeout')
  assert.equal(JSON.parse(records[0]).outcome, 'timeout')
  assert.ok(!records.join('').includes(origin))
})

test('Next control flow is rethrown unchanged and not logged as an upstream success or failure', async t => {
  const records = logs(t), original = globalThis.fetch, control = new Error('framework-control')
  globalThis.fetch = async () => { throw control }
  t.after(() => { globalThis.fetch = original })
  await assert.rejects(requestCMSJSON('catalog', 'http://localhost', {}, decodeObject, { rethrow(error) { if (error === control) throw error } }), error => error === control)
  assert.deepEqual(records, [])
})

test('arbitrary network exceptions do not cross the safe error/log boundary', async t => {
  const records = logs(t), original = globalThis.fetch
  globalThis.fetch = async () => { throw new Error('Authorization=super-private-token') }
  t.after(() => { globalThis.fetch = original })
  await assert.rejects(requestCMSJSON('content', 'http://localhost', {}, decodeObject), error => error instanceof CMSUnavailableError && error.reason === 'network' && !error.message.includes('super-private-token'))
  assert.ok(!records.join('').includes('super-private-token'))
  assert.equal(routeTemplate('/secret-user-path?name=test'), '/other')
})

test('CMS concurrency limit bounds simultaneous reads and logs queue waits', async t => {
  const records = logs(t), previous = process.env.CMS_MAX_CONCURRENCY
  process.env.CMS_MAX_CONCURRENCY = '4'
  t.after(() => { if (previous === undefined) delete process.env.CMS_MAX_CONCURRENCY; else process.env.CMS_MAX_CONCURRENCY = previous })
  let active = 0, maximum = 0
  const origin = await server(t, async (_req, res) => {
    active++
    maximum = Math.max(maximum, active)
    await new Promise(resolve => setTimeout(resolve, 20))
    active--
    res.setHeader('Content-Type', 'application/json')
    res.end('{}')
  })
  const results = await Promise.all(Array.from({ length: 20 }, (_, index) =>
    requestCMSJSON('catalog', `${origin}/catalog?index=${index}`, {}, decodeObject)))
  assert.equal(results.length, 20)
  assert.equal(maximum, 4)
  const events = records.map(JSON.parse).filter(event => event.event === 'cms.request')
  assert.ok(events.length > 0)
  assert.ok(events.every(event => event.outcome === 'ok'))
  assert.ok(events.some(event => event.waitedSemaphore === true && event.queueMs > 0))
})

test('identical concurrent reads share a single CMS request', async t => {
  logs(t)
  let hits = 0
  const origin = await server(t, async (_req, res) => {
    hits++
    await new Promise(resolve => setTimeout(resolve, 20))
    res.setHeader('Content-Type', 'application/json')
    res.end('{"items":[]}')
  })
  const read = () => requestCMSJSON('catalog', `${origin}/api/projects/catalog?slug=shared`, {}, data => decodeObject(data).items)
  const results = await Promise.all(Array.from({ length: 5 }, read))
  assert.deepEqual(results, [[], [], [], [], []])
  assert.equal(hits, 1)
  await read()
  assert.equal(hits, 2)
})

test('a fresh readiness read never joins an identical stuck read', async t => {
  logs(t)
  let hits = 0
  const origin = await server(t, () => { hits++ })
  const stuck = requestCMSJSON('catalog.readiness', `${origin}/api/projects/catalog`, { signal: AbortSignal.timeout(5000) }, decodeObject)
  stuck.catch(() => {})
  while (hits === 0) await new Promise(resolve => setTimeout(resolve, 1))
  await assert.rejects(
    requestCMSJSON('catalog.readiness', `${origin}/api/projects/catalog`, { signal: AbortSignal.timeout(300) }, decodeObject, { fresh: true }),
    error => error instanceof CMSUnavailableError && error.reason === 'timeout',
  )
  assert.equal(hits, 2, 'A fresh read reused the stuck upstream request')
})

test('a read waiting for a slot times out at its own timeout and never reaches CMS', async t => {
  const records = logs(t), previous = process.env.CMS_MAX_CONCURRENCY
  process.env.CMS_MAX_CONCURRENCY = '1'
  t.after(() => { if (previous === undefined) delete process.env.CMS_MAX_CONCURRENCY; else process.env.CMS_MAX_CONCURRENCY = previous })
  let hits = 0, release
  const gate = new Promise(resolve => { release = resolve })
  t.after(() => release())
  const origin = await server(t, async (_req, res) => {
    hits++
    await gate
    res.setHeader('Content-Type', 'application/json')
    res.end('{}')
  })
  const first = requestCMSJSON('catalog', `${origin}/catalog?first`, {}, decodeObject)
  while (hits === 0) await new Promise(resolve => setTimeout(resolve, 1))
  const started = performance.now()
  await assert.rejects(requestCMSJSON('catalog', `${origin}/catalog?second`, { signal: AbortSignal.timeout(30) }, decodeObject), error => error instanceof CMSUnavailableError && error.reason === 'timeout')
  assert.ok(performance.now() - started < 1000)
  assert.equal(hits, 1)
  release()
  await first
  const event = records.map(JSON.parse).find(record => record.event === 'cms.request' && record.outcome === 'timeout')
  assert.equal(event.waitedSemaphore, true)
  assert.ok(event.queueMs > 0)
})
