import test from 'node:test'
import assert from 'node:assert/strict'
import { blockContentEndpoint } from '../src/collections/block-content-endpoint'

const apiKey = 'block-content-test-key-0123456789abcdef'

async function withSiteEnv<T>(run: () => Promise<T>) {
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
