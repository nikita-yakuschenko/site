import test from 'node:test'
import assert from 'node:assert/strict'
import { blockContentEndpoint } from '../src/collections/block-content-endpoint'
import { clearBlockContentCache, logBlockContentCacheSummary } from '../src/collections/block-content-cache'
import { notifySiteRevalidate } from '../src/config/revalidate'
import { createDraftPreviewToken } from '../../src/lib/draft-preview-token'

const apiKey = 'block-content-test-key-0123456789abcdef'

async function withSiteEnv<T>(run: () => Promise<T>) {
  // Каждый тест начинает с пустого кэша, иначе соседние тесты видят сохранённый ответ.
  clearBlockContentCache()
  const previous = { key: process.env.CMS_SITE_API_KEY, url: process.env.CMS_PUBLIC_URL, log: process.env.CMS_CACHE_LOG }
  process.env.CMS_SITE_API_KEY = apiKey
  process.env.CMS_PUBLIC_URL = 'http://cms.test'
  try { return await run() } finally {
    for (const [name, value] of [['CMS_SITE_API_KEY', previous.key], ['CMS_PUBLIC_URL', previous.url], ['CMS_CACHE_LOG', previous.log]] as const) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
}

test('blocks/content does not ask Payload for configurationTemplates or forms', async () => {
  // Ответ сайту собирается из parts, defaults и key. configurationTemplates и forms в него
  // не попадают, поэтому их чтение из Postgres — чистая потеря: десятки join на запрос.
  let select: Record<string, unknown> | undefined
  const req = {
    url: 'http://cms.test/api/blocks/content?all=1&route=/manufacture',
    headers: new Headers({ authorization: `Bearer ${apiKey}` }),
    payload: { find: async (args: { select?: Record<string, unknown> }) => { select = args.select; return { docs: [] } } },
  }
  await withSiteEnv(async () => {
    const response = await blockContentEndpoint.handler!(req as never)
    assert.equal(response.status, 200)
    assert.ok(select, 'эндпоинт должен передавать select в payload.find')
    assert.equal(select!.configurationTemplates, false)
    assert.equal(select!.forms, false)
  })
})

test('blocks/content returns saved block copy for the requested route only', async () => {
  const docs = [
    {
      key: 'manufacture', defaults: { contentBinding: 'react' },
      parts: [
        { key: 'manufacture.content.heading', title: 'Заголовок', text: 'Текст', textMore: null, href: null, image: null },
        { key: 'manufacture.structure', title: 'Структура' },
        { key: 'manufacture.content.person', title: 'Персона', text: 'Имя', textMore: 'Подпись', image: { url: '/media/person.webp' } },
      ],
    },
    { key: 'other', defaults: { contentBinding: 'react', contentScope: '/about' }, parts: [] },
    { key: 'static', defaults: null, parts: [{ key: 'static.content.x', title: 'X' }] },
  ]
  const req = {
    url: 'http://cms.test/api/blocks/content?all=1&route=/manufacture',
    headers: new Headers({ authorization: `Bearer ${apiKey}` }),
    payload: { find: async () => ({ docs }) },
  }
  await withSiteEnv(async () => {
    const response = await blockContentEndpoint.handler!(req as never)
    const body = await response.json() as { blocks: unknown[] }
    assert.deepEqual(body.blocks, [{
      key: 'manufacture', scope: '', gallery: false,
      parts: [
        { key: 'manufacture.content.heading', title: 'Заголовок', text: 'Текст', textMore: '', href: '', image: '', originalImage: '' },
        { key: 'manufacture.content.person', title: 'Персона', text: 'Имя', textMore: 'Подпись', href: '', image: 'http://cms.test/media/person.webp', originalImage: '' },
      ],
    }])
  })
})

test('blocks/content returns quiz copy and the linked slug for the page', async () => {
  const docs = [{
    key: 'quiz',
    defaults: { contentBinding: 'react', contentScope: '/modulnye-doma' },
    parts: [
      { key: 'quiz.heading', title: 'Заголовок', text: 'Подберём дом', textMore: null, href: null, image: null },
      { key: 'quiz.intro', title: 'Описание', text: 'Ответьте на четыре вопроса.', textMore: null, href: null, image: null },
      { key: 'quiz.submitLabel', title: 'Кнопка отправки', text: 'Оставить заявку', textMore: null, href: null, image: null },
      { key: 'quiz.quiz', title: 'Квиз', quiz: { slug: 'modulnye-doma' } },
    ],
  }]
  const req = cachedReq('http://cms.test/api/blocks/content?all=1&route=/modulnye-doma', async () => ({ docs }))
  await withSiteEnv(async () => {
    const body = await (await blockContentEndpoint.handler!(req as never)).json() as { blocks: { key: string; scope: string; parts: { key: string; title: string; text: string; quiz?: string }[] }[] }
    const quiz = body.blocks.find(block => block.key === 'quiz')
    assert.ok(quiz, 'блок квиза должен попасть в ответ маршрута')
    assert.equal(quiz!.scope, '/modulnye-doma')
    assert.deepEqual(quiz!.parts.map(part => [part.key, part.text, part.quiz]), [
      ['quiz.heading', 'Подберём дом', undefined],
      ['quiz.intro', 'Ответьте на четыре вопроса.', undefined],
      ['quiz.submitLabel', 'Оставить заявку', undefined],
      ['quiz.quiz', '', 'modulnye-doma'],
    ])
  })
})

function cachedReq(url: string, find: () => Promise<{ docs: unknown[] }>) {
  return {
    url,
    headers: new Headers({ authorization: `Bearer ${apiKey}` }),
    payload: { find: async () => find() },
  }
}

test('blocks/content answers a repeated route request without reading the database again', async () => {
  let finds = 0
  const req = cachedReq('http://cms.test/api/blocks/content?all=1&route=/manufacture', async () => {
    finds++
    return { docs: [{ key: 'manufacture', defaults: { contentBinding: 'react' }, parts: [{ key: 'manufacture.content.heading', title: 'Заголовок' }] }] }
  })
  await withSiteEnv(async () => {
    const first = await blockContentEndpoint.handler!(req as never)
    const second = await blockContentEndpoint.handler!(req as never)
    assert.equal(finds, 1)
    assert.deepEqual(await second.json(), await first.json())
  })
})

test('the common answer is shared by every route and scope blocks are added only for their route', async () => {
  let finds = 0
  const docs = [
    { key: 'common', defaults: { contentBinding: 'react' }, parts: [{ key: 'common.content.heading', title: 'Общий' }] },
    { key: 'manufacture', defaults: { contentBinding: 'react', contentScope: '/manufacture' }, parts: [{ key: 'manufacture.content.heading', title: 'Производство' }] },
    { key: 'about', defaults: { contentBinding: 'react', contentScope: '/about' }, parts: [{ key: 'about.content.heading', title: 'О нас' }] },
    { key: 'static', defaults: null, parts: [{ key: 'static.content.heading', title: 'X' }] },
  ]
  const req = (route: string) => cachedReq(`http://cms.test/api/blocks/content?all=1&route=${encodeURIComponent(route)}`, async () => {
    finds++
    return { docs }
  })
  await withSiteEnv(async () => {
    const keys = async (route: string) => ((await (await blockContentEndpoint.handler!(req(route) as never)).json()) as { blocks: { key: string }[] }).blocks.map(block => block.key)
    assert.deepEqual(await keys('/manufacture'), ['common', 'manufacture'])
    assert.equal(finds, 2)
    assert.deepEqual(await keys('/about'), ['common', 'about'])
    assert.equal(finds, 3)
    // Маршрут без scope-блоков читает только общий ключ: лишнего похода в базу нет.
    assert.deepEqual(await keys('/contacts'), ['common'])
    assert.equal(finds, 3)
  })
})

test('all=1 without a route keeps every scoped block', async () => {
  const docs = [
    { key: 'common', defaults: { contentBinding: 'react' }, parts: [] },
    { key: 'about', defaults: { contentBinding: 'react', contentScope: '/about' }, parts: [] },
  ]
  const req = cachedReq('http://cms.test/api/blocks/content?all=1', async () => ({ docs }))
  await withSiteEnv(async () => {
    const body = await (await blockContentEndpoint.handler!(req as never)).json() as { blocks: { key: string }[] }
    assert.deepEqual(body.blocks.map(block => block.key).sort(), ['about', 'common'])
  })
})

test('blocks/content caches key= requests separately', async () => {
  const finds = new Map<string, number>()
  const req = (key: string) => cachedReq(`http://cms.test/api/blocks/content?key=${key}`, async () => {
    finds.set(key, (finds.get(key) || 0) + 1)
    return { docs: [{ parts: [{ key: `${key}.heading`, title: key }] }] }
  })
  await withSiteEnv(async () => {
    await blockContentEndpoint.handler!(req('popularProjects') as never)
    await blockContentEndpoint.handler!(req('popularProjects') as never)
    await blockContentEndpoint.handler!(req('seriesBento') as never)
    assert.deepEqual([...finds], [['popularProjects', 1], ['seriesBento', 1]])
  })
})

test('the blocks tag drops the cached answer on the next request', async () => {
  let text = 'Старый текст'
  const req = cachedReq('http://cms.test/api/blocks/content?key=hero', async () => ({
    docs: [{ parts: [{ key: 'hero.content.heading', title: 'Заголовок', text }] }],
  }))
  await withSiteEnv(async () => {
    assert.equal((await (await blockContentEndpoint.handler!(req as never)).json() as { parts: { text: string }[] }).parts[0].text, 'Старый текст')
    text = 'Новый текст'
    const warn = console.warn
    console.warn = () => {}
    try { notifySiteRevalidate(['blocks']) } finally { console.warn = warn }
    assert.equal((await (await blockContentEndpoint.handler!(req as never)).json() as { parts: { text: string }[] }).parts[0].text, 'Новый текст')
  })
})

test('правка подписи кнопки и ссылки квиза снимает ответ маршрута', async () => {
  // Сохранение блока сбрасывает весь кэш `blocks`, поэтому страница читает новый
  // слаг и новую подпись, а не ответ, собранный до правки.
  let slug = 'modulnye-doma'
  let submitLabel = 'Оставить заявку'
  const req = cachedReq('http://cms.test/api/blocks/content?all=1&route=/modulnye-doma', async () => ({
    docs: [{
      key: 'quiz',
      defaults: { contentBinding: 'react', contentScope: '/modulnye-doma' },
      parts: [
        { key: 'quiz.submitLabel', title: 'Кнопка отправки', text: submitLabel },
        { key: 'quiz.quiz', title: 'Квиз', quiz: { slug } },
      ],
    }],
  }))
  const read = async () => {
    const body = await (await blockContentEndpoint.handler!(req as never)).json() as { blocks: { parts: { key: string; text: string; quiz?: string }[] }[] }
    const parts = body.blocks[0].parts
    return [parts.find(part => part.key === 'quiz.quiz')?.quiz, parts.find(part => part.key === 'quiz.submitLabel')?.text]
  }
  await withSiteEnv(async () => {
    assert.deepEqual(await read(), ['modulnye-doma', 'Оставить заявку'])
    slug = 'modulnye-doma-v2'
    submitLabel = 'Получить расчёт'
    clearBlockContentCache()
    assert.deepEqual(await read(), ['modulnye-doma-v2', 'Получить расчёт'])
  })
})

async function captureCacheLog(run: () => Promise<void>) {
  const lines: Record<string, unknown>[] = []
  process.env.CMS_CACHE_LOG = 'brief'
  const log = console.log
  console.log = (message?: unknown) => {
    if (typeof message === 'string' && message.includes('"event":"cms.cache"')) lines.push(JSON.parse(message) as Record<string, unknown>)
  }
  try { await run() } finally { console.log = log }
  return lines
}

test('cms.cache logs a line per read with the key type, bytes and durations', async () => {
  const docs = [
    { key: 'common', defaults: { contentBinding: 'react' }, parts: [{ key: 'common.content.heading', title: 'Общий', text: 'Текст' }] },
    { key: 'manufacture', defaults: { contentBinding: 'react', contentScope: '/manufacture' }, parts: [{ key: 'manufacture.content.heading', title: 'Производство' }] },
  ]
  const req = cachedReq('http://cms.test/api/blocks/content?all=1&route=/manufacture', async () => ({ docs }))
  await withSiteEnv(async () => {
    const lines = await captureCacheLog(async () => {
      await blockContentEndpoint.handler!(req as never)
      await blockContentEndpoint.handler!(req as never)
      await blockContentEndpoint.handler!(cachedReq('http://cms.test/api/blocks/content?key=hero', async () => ({ docs: [{ parts: [{ key: 'hero.content.heading', title: 'Герой' }] }] })) as never)
    })
    assert.equal(lines.length, 5)
    assert.deepEqual(lines.map(line => [line.key, line.hit]), [
      ['route:common', false], ['route:/manufacture', false],
      ['route:common', true], ['route:/manufacture', true],
      ['key:hero', false],
    ])
    for (const line of lines) {
      assert.equal(line.event, 'cms.cache')
      assert.equal(typeof line.bytes, 'number')
      assert.ok((line.bytes as number) > 0)
      assert.equal(typeof line.durMs, 'number')
      // queueMs пишется только при явной точке ожидания; её в обработчике нет.
      if ('queueMs' in line) assert.ok((line.queueMs as number) <= (line.durMs as number))
      if (line.hit) assert.ok(!('buildMs' in line), 'buildMs только при промахе')
      else assert.equal(typeof line.buildMs, 'number')
    }
  })
})

test('the five-minute summary carries the fields DevOps reads', async () => {
  await withSiteEnv(async () => {
    const lines = await captureCacheLog(async () => {
      await blockContentEndpoint.handler!(cachedReq('http://cms.test/api/blocks/content?key=hero', async () => ({ docs: [{ parts: [] }] })) as never)
      await blockContentEndpoint.handler!(cachedReq('http://cms.test/api/blocks/content?key=hero', async () => ({ docs: [{ parts: [] }] })) as never)
      logBlockContentCacheSummary()
    })
    const summary = lines.find(line => line.summary === true)
    assert.ok(summary, 'сводка должна быть в логе')
    assert.equal(summary!.keys, 1)
    assert.equal(summary!.hits, 1)
    assert.equal(summary!.misses, 1)
    assert.equal(summary!.evictions, 0)
    assert.ok((summary!.sizeBytes as number) > 0)
    assert.equal(typeof summary!.sinceUtc, 'string')
  })
})

test('blocks/content serves saved drafts only with a signed preview link', async () => {
  const calls: { draft?: boolean }[] = []
  const docs = [{ key: 'manufacture', defaults: { contentBinding: 'react' }, parts: [{ key: 'manufacture.content.heading', title: 'Заголовок', text: 'Черновик' }] }]
  const req = (query: string) => ({
    url: `http://cms.test/api/blocks/content?${query}`,
    headers: new Headers({ authorization: `Bearer ${apiKey}` }),
    payload: { find: async (args: { draft?: boolean }) => { calls.push(args); return { docs } } },
  })
  const read = (query: string) => blockContentEndpoint.handler!(req(query) as never)
  await withSiteEnv(async () => {
    const token = createDraftPreviewToken('/manufacture')
    assert.ok(token, 'токен черновика должен собираться')
    // Без подписи и с подделкой черновик не отдаётся, даже с ключом сайта.
    assert.equal((await read('all=1&route=/manufacture&draft=1')).status, 401)
    assert.equal((await read('all=1&route=/manufacture&draft=1&token=forge')).status, 401)
    // Ссылка, выданная на одну страницу, не открывает черновик другой.
    assert.equal((await read(`all=1&route=/about&draft=1&token=${encodeURIComponent(token!)}`)).status, 401)

    const response = await read(`all=1&route=/manufacture&draft=1&token=${encodeURIComponent(token!)}`)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.ok(calls.length > 0 && calls.every(call => call.draft === true), 'черновик читается только версиями')

    // Черновик не кэшируется: повторная ссылка видит новую сохранённую правку.
    docs[0]!.parts[0]!.text = 'Черновик 2'
    const again = await read(`all=1&route=/manufacture&draft=1&token=${encodeURIComponent(token!)}`)
    const body = await again.json() as { blocks: { parts: { text: string }[] }[] }
    assert.equal(body.blocks[0]!.parts[0]!.text, 'Черновик 2')

    // Обычный запрос сайта по-прежнему читает опубликованные записи.
    calls.length = 0
    const published = await read('all=1&route=/manufacture')
    assert.equal(published.status, 200)
    assert.ok(calls.length > 0 && calls.every(call => call.draft === undefined))
  })
})
