import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'

// Подписи блоков читаются на request time и через заголовки запроса: вне
// запроса Next на обоих вызовах бросает ошибку, поэтому тест даёт тот же
// пустой контекст, что и фреймворк.
mock.module('next/server', { namedExports: { connection: async () => {} } })
mock.module('next/headers', { namedExports: { headers: async () => new Headers() } })
// Next rethrows its own control-flow errors; the test only needs the read itself.
mock.module('next/navigation', { namedExports: { unstable_rethrow: () => {} } })

const { applyPopularProjects } = await import('../../src/lib/popular-content.ts')
const { applySeriesBento } = await import('../../src/lib/series-content.ts')
const { cmsBudgetRemaining } = await import('../../src/lib/cms/budget.ts')
const { resetSnapshotStore } = await import('../../src/lib/cms/snapshot.ts')

const internals = React.__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE

// Next даёт каждый рендер свой React cache dispatcher; здесь один dispatcher — один рендер.
function render(t) {
  const roots = new Map()
  internals.A = { getCacheForType: create => {
    if (!roots.has(create)) roots.set(create, create())
    return roots.get(create)
  } }
  t.after(() => { internals.A = null })
}

function clock(t) {
  const real = performance.now.bind(performance)
  let offset = 0
  performance.now = () => real() + offset
  t.after(() => { performance.now = real })
  return { advance: ms => { offset += ms } }
}

function setup(t, payloads) {
  const calls = []
  const records = []
  const fetch = globalThis.fetch
  const info = console.info, warn = console.warn
  const env = {}
  for (const key of ['CMS_SITE_API_KEY', 'CMS_PUBLIC_URL', 'CMS_REQUEST_LOGS']) env[key] = process.env[key]
  process.env.CMS_SITE_API_KEY = 'parts-test-key'
  process.env.CMS_PUBLIC_URL = 'https://cms.example.test'
  // Успешный быстрый ответ всё равно должен оставить строку cms.request.
  process.env.CMS_REQUEST_LOGS = 'all'
  console.info = console.warn = value => records.push(value)
  const state = { online: true }
  globalThis.fetch = async (url, init = {}) => {
    const parsed = new URL(String(url))
    calls.push({ path: parsed.pathname, key: parsed.searchParams.get('key'), init })
    const payload = payloads[parsed.searchParams.get('key')]
    if (!state.online || payload === undefined) throw new Error('CMS is down')
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  t.after(() => {
    globalThis.fetch = fetch; console.info = info; console.warn = warn
    for (const [key, value] of Object.entries(env)) { if (value === undefined) delete process.env[key]; else process.env[key] = value }
  })
  return { calls, records, state }
}

function events(records, name) {
  return records.map(value => JSON.parse(value)).filter(event => event.event === name)
}

// Каталог здесь ни при чём: тест смотрит только на чтение подписей.
const catalog = { list: async () => ({ items: [], rest: [] }) }

const popularParts = [
  { key: 'popularProjects.heading', text: 'Воплощённые проекты' },
  { key: 'popularProjects.button', text: 'Смотреть все' },
]
const seriesParts = [
  { key: 'seriesBento.heading', text: 'Дома по сериям' },
  { key: 'seriesBento.button', text: 'Выбрать дом' },
  { key: 'seriesBento.slot.0', text: 'Барнхаусы', href: 'barn', image: '/series/barn.jpg' },
]

test('подписи популярных проектов идут через общий путь с кэшем по тегу blocks', async t => {
  resetSnapshotStore()
  render(t)
  const { calls, records } = setup(t, { popularProjects: { parts: popularParts } })

  const { blocks, projects } = await applyPopularProjects([{ blockType: 'popularProjects', heading: 'старое' }], catalog, 'avgst')

  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, '/api/blocks/content')
  assert.equal(calls[0].key, 'popularProjects')
  assert.equal(calls[0].init.cache, undefined, 'no-store обошёл бы тег blocks')
  assert.equal(calls[0].init.next?.revalidate, 30)
  assert.deepEqual(calls[0].init.next?.tags, ['blocks'])
  assert.ok(calls[0].init.signal instanceof AbortSignal, 'у запроса должен быть сигнал таймаута из бюджета')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer parts-test-key')

  // Ответ не изменился: те же подписи и тот же null-путь для слотов.
  assert.equal(blocks[0].heading, 'Воплощённые проекты')
  assert.equal(blocks[0].catalogLabel, 'Смотреть все')
  assert.deepEqual(projects, [])
  const request = events(records, 'cms.request').at(-1)
  assert.equal(request.operation, 'content')
  assert.equal(request.outcome, 'ok')
})

test('подписи серий идут через общий путь с кэшем по тегу blocks', async t => {
  resetSnapshotStore()
  render(t)
  const { calls, records } = setup(t, { seriesBento: { parts: seriesParts } })

  const blocks = await applySeriesBento([{ blockType: 'seriesBento', heading: 'старое' }], catalog, 'avgst')

  assert.equal(calls.length, 1)
  assert.equal(calls[0].key, 'seriesBento')
  assert.equal(calls[0].init.next?.revalidate, 30)
  assert.deepEqual(calls[0].init.next?.tags, ['blocks'])
  assert.ok(calls[0].init.signal instanceof AbortSignal)

  assert.equal(blocks[0].heading, 'Дома по сериям')
  assert.equal(blocks[0].catalogLabel, 'Выбрать дом')
  assert.equal(blocks[0].items[0].title, 'Барнхаусы')
  assert.equal(blocks[0].items[0].href, '/catalog?series=barn')
  assert.equal(blocks[0].items[0].image, '/series/barn.jpg')
  assert.equal(events(records, 'cms.request').at(-1).operation, 'content')
})

test('при отказе CMS популярные подписи берутся из снимка, а не пропадают', async t => {
  resetSnapshotStore()
  render(t)
  const first = setup(t, { popularProjects: { parts: popularParts } })
  const online = await applyPopularProjects([{ blockType: 'popularProjects' }], catalog, 'avgst')
  assert.equal(online.blocks[0].heading, 'Воплощённые проекты')
  first.state.online = false

  render(t)
  const offline = await applyPopularProjects([{ blockType: 'popularProjects', heading: 'старое' }], catalog, 'avgst')

  assert.equal(offline.blocks[0].heading, 'Воплощённые проекты')
  assert.equal(offline.blocks[0].catalogLabel, 'Смотреть все')
  const fallback = events(first.records, 'cms.fallback').at(-1)
  assert.equal(fallback.operation, 'content')
  assert.equal(fallback.reason, 'network')
})

test('при отказе CMS подписи серий берутся из снимка, а не пропадают', async t => {
  resetSnapshotStore()
  render(t)
  const first = setup(t, { seriesBento: { parts: seriesParts } })
  const online = await applySeriesBento([{ blockType: 'seriesBento' }], catalog, 'avgst')
  assert.equal(online[0].items[0].title, 'Барнхаусы')
  first.state.online = false

  render(t)
  const offline = await applySeriesBento([{ blockType: 'seriesBento', heading: 'старое' }], catalog, 'avgst')

  assert.equal(offline[0].heading, 'Дома по сериям')
  assert.equal(offline[0].items[0].title, 'Барнхаусы')
  assert.equal(events(first.records, 'cms.fallback').at(-1).reason, 'network')
})

test('пустой ответ CMS оставляет подписи прежними', async t => {
  resetSnapshotStore()
  render(t)
  const { calls } = setup(t, { popularProjects: {} })

  const { blocks } = await applyPopularProjects([{ blockType: 'popularProjects', heading: 'старое' }], catalog, 'avgst')

  assert.equal(calls.length, 1)
  assert.equal(blocks[0].heading, 'старое')
  assert.equal(blocks[0].catalogLabel, undefined)
})

test('потраченный бюджет рендера останавливает запрос, и снимок отдаёт прежние подписи', async t => {
  resetSnapshotStore()
  render(t)
  const { calls, records } = setup(t, { popularProjects: { parts: popularParts } })
  await applyPopularProjects([{ blockType: 'popularProjects' }], catalog, 'avgst')
  const requested = calls.length

  render(t)
  // Бюджет рендера стартует с первого чтения CMS и общий для всех чтений.
  cmsBudgetRemaining()
  const time = clock(t)
  time.advance(5000)
  const { blocks } = await applyPopularProjects([{ blockType: 'popularProjects' }], catalog, 'avgst')

  assert.equal(calls.length, requested, 'запрос при потраченном бюджете не выполняется')
  assert.equal(blocks[0].heading, 'Воплощённые проекты')
  const fallback = events(records, 'cms.fallback').at(-1)
  assert.equal(fallback.operation, 'content')
  assert.equal(fallback.reason, 'budget')
  assert.equal(events(records, 'cms.budget').length, 1)
})
