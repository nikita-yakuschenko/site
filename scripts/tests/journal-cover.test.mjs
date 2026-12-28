import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { journalCoverSrc } from '../../src/app/journal/cover.ts'
import { GET } from '../../src/app/api/journal/cover/[id]/route.ts'

// В репозитории теперь лежат настоящие обложки, поэтому внешние сценарии
// уводим в пустую папку: иначе маршрут найдёт локальный файл и не пойдёт в сеть.
async function emptyCoversDir(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'journal-covers-empty-'))
  process.env.JOURNAL_COVERS_DIR = dir
  t.after(async () => {
    delete process.env.JOURNAL_COVERS_DIR
    await rm(dir, { recursive: true, force: true })
  })
}

const rutubeCovers = {
  'norvegiya-l-v-tsifrah': 'https://pic.rtbcdn.ru/video/fb/67/fb6755c4b450f4564f3c09581dfc8c1c.jpg',
  'derevyannie-stropilnie-fermi-na-mzp': 'https://pic.rtbcdn.ru/video/3e/e4/3ee4e95156268c7540ac96cfeb061b49.jpg',
  'modulnii-dom-57-obzor-vnutri-i-snaruzhi': 'https://pic.rtbcdn.ru/video/eb/6a/eb6ade1c0599e0aa89de894697d8f9cf.jpg',
  'modulnii-dom-57-otziv-chast-3': 'https://pic.rtbcdn.ru/video/2d/2b/2d2bdaee068dd13907ca1afe4d3a4036.jpg',
  'modulnii-dom-banya-57': 'https://pic.rtbcdn.ru/video/2024-10-16/00/39/00399d7123c27d725d0d45fe7bf97478.jpg',
}

test('youtube covers go through the local route', () => {
  assert.equal(journalCoverSrc('https://img.youtube.com/vi/h6wI-Y1wRaE/maxresdefault.jpg'), '/api/journal/cover/h6wI-Y1wRaE')
  assert.equal(journalCoverSrc('https://i.ytimg.com/vi/h6wI-Y1wRaE/hqdefault.jpg', 'slug'), '/api/journal/cover/h6wI-Y1wRaE')
})

test('empty covers get the rutube preview, other empties stay empty', () => {
  for (const [slug, cover] of Object.entries(rutubeCovers)) assert.equal(journalCoverSrc('', slug), cover, slug)
  assert.equal(journalCoverSrc('', 'unknown-slug'), '')
  assert.equal(journalCoverSrc(''), '')
})

test('other covers stay as is', () => {
  const tildacdn = 'https://static.tildacdn.com/tild3633-3835-4331-b534-653936656537/photo.jpg'
  assert.equal(journalCoverSrc(tildacdn, 'slug'), tildacdn)
  assert.equal(journalCoverSrc('/media/reviews/review-barn.jpg'), '/media/reviews/review-barn.jpg')
})

test('local cover is served without network', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'journal-covers-'))
  process.env.JOURNAL_COVERS_DIR = dir
  t.after(async () => {
    delete process.env.JOURNAL_COVERS_DIR
    await rm(dir, { recursive: true, force: true })
  })
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9])
  await writeFile(path.join(dir, 'h6wI-Y1wRaE.jpg'), bytes)

  let called = false
  mock.method(globalThis, 'fetch', async () => {
    called = true
    return new Response(null, { status: 500 })
  })
  t.after(() => mock.restoreAll())

  const response = await GET(new Request('http://localhost/api/journal/cover/h6wI-Y1wRaE'), { params: Promise.resolve({ id: 'h6wI-Y1wRaE' }) })
  assert.equal(response.status, 200)
  assert.equal(called, false)
  assert.equal(response.headers.get('content-type'), 'image/jpeg')
  assert.equal(response.headers.get('content-length'), String(bytes.length))
  assert.equal(response.headers.get('cache-control'), 'public, max-age=604800, s-maxage=31536000, immutable')
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes)
})

test('external fallback checks img.youtube.com first and keeps the cache', async t => {
  await emptyCoversDir(t)
  const calls = []
  mock.method(globalThis, 'fetch', async url => {
    calls.push(String(url))
    return String(url) === 'https://img.youtube.com/vi/h6wI-Y1wRaE/hqdefault.jpg'
      ? new Response('jpeg-bytes', { headers: { 'content-type': 'image/jpeg' } })
      : new Response(null, { status: 404 })
  })
  t.after(() => mock.restoreAll())

  const response = await GET(new Request('http://localhost/api/journal/cover/h6wI-Y1wRaE'), { params: Promise.resolve({ id: 'h6wI-Y1wRaE' }) })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'public, max-age=604800, s-maxage=31536000, immutable')
  assert.equal(response.headers.get('content-type'), 'image/jpeg')
  assert.equal(await response.text(), 'jpeg-bytes')
  assert.deepEqual(calls, [
    'https://img.youtube.com/vi/h6wI-Y1wRaE/sddefault.jpg',
    'https://img.youtube.com/vi/h6wI-Y1wRaE/hqdefault.jpg',
  ])
})

test('route answers 404 with a short negative cache when every source fails', async t => {
  await emptyCoversDir(t)
  const calls = []
  mock.method(globalThis, 'fetch', async url => {
    calls.push(String(url))
    return new Response(null, { status: 404 })
  })
  t.after(() => mock.restoreAll())

  const response = await GET(new Request('http://localhost/api/journal/cover/h6wI-Y1wRaE'), { params: Promise.resolve({ id: 'h6wI-Y1wRaE' }) })
  assert.equal(response.status, 404)
  assert.equal(response.headers.get('cache-control'), 'public, max-age=60')
  assert.equal(calls.length, 6)
})

test('external fetches share a 1.5 s budget and do not hang', async t => {
  await emptyCoversDir(t)
  // AbortSignal.timeout держит нереф-таймер: без своего интервала test runner
  // решает, что событийный цикл пуст, и отменяет тест раньше срока.
  const keepAlive = setInterval(() => {}, 250)
  t.after(() => clearInterval(keepAlive))
  mock.method(globalThis, 'fetch', async (url, options) => new Promise((resolve, reject) => {
    const signal = options?.signal
    if (!signal) return reject(new Error('fetch without a timeout signal'))
    if (signal.aborted) return reject(new Error('aborted'))
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
  }))
  t.after(() => mock.restoreAll())

  const started = Date.now()
  const response = await GET(new Request('http://localhost/api/journal/cover/h6wI-Y1wRaE'), { params: Promise.resolve({ id: 'h6wI-Y1wRaE' }) })
  const elapsed = Date.now() - started
  assert.equal(response.status, 404)
  assert.ok(elapsed < 2500, `route waited ${elapsed} ms`)
})

test('route answers 404 for a malformed id without network', async t => {
  let called = false
  mock.method(globalThis, 'fetch', async () => {
    called = true
    return new Response(null)
  })
  t.after(() => mock.restoreAll())

  const response = await GET(new Request('http://localhost/api/journal/cover/short'), { params: Promise.resolve({ id: 'short' }) })
  assert.equal(response.status, 404)
  assert.equal(called, false)
})
