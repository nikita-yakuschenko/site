import test from 'node:test'
import assert from 'node:assert/strict'
import { blockContentEndpoint } from '../src/collections/block-content-endpoint'
import { clearBlockContentCache } from '../src/collections/block-content-cache'
import { notifySiteRevalidate } from '../src/config/revalidate'

const apiKey = 'block-content-test-key-0123456789abcdef'

async function withSiteEnv<T>(run: () => Promise<T>) {
  // Каждый тест начинает с пустого кэша, иначе соседние тесты видят сохранённый ответ.
  clearBlockContentCache()
  const previous = { key: process.env.CMS_SITE_API_KEY, url: process.env.CMS_PUBLIC_URL }
  process.env.CMS_SITE_API_KEY = apiKey
  process.env.CMS_PUBLIC_URL = 'http://cms.test'
  try { return await run() } finally {
    for (const [name, value] of [['CMS_SITE_API_KEY', previous.key], ['CMS_PUBLIC_URL', previous.url]] as const) {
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
