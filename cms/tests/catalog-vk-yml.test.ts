import assert from 'node:assert/strict'
import test from 'node:test'
import type { Project, ProjectPrice } from '../src/payload-types'
import { catalogVkYml, vkOfferPictures } from '../src/config/catalog-vk-yml'
import { projectYmlFeedEndpoint, ymlFeedUrl } from '../src/collections/project-yml-endpoint'
import type { PayloadRequest } from 'payload'

const p = (overrides: Partial<Project> = {}) => ({
  id: 1,
  name: 'Барнхаус 76',
  slug: 'barnhouse-76',
  _status: 'published',
  technologyBadge: 'Модульный',
  areaValue: 76,
  bedrooms: 2,
  bathrooms: 1,
  floorsValue: 1,
  imageUrl: '/main.jpg',
  exteriors: [
    { image: '/facade-1.jpg', isPrimary: true },
    { image: '/facade-2.jpg' },
    { image: '/facade-3.jpg' },
    { image: '/facade-4.jpg' },
  ],
  interiors: [{ image: '/int-1.jpg' }, { image: '/int-2.jpg' }, { image: '/int-3.jpg' }, { image: '/int-4.jpg' }],
  plans: [{ floors: [{ image: '/plan.jpg', rooms: [{ name: 'Холл', area: '5' }] }] }],
  ...overrides,
} as Project)

const price = { project: 1, configuration: 'low', region: 'cash-nn', price: 2864000 } as ProjectPrice

test('vk pictures: main, up to three facades, up to three interiors, plan last', () => {
  assert.deepEqual(vkOfferPictures(p(), 'https://cms.avgst.ru'), [
    'https://cms.avgst.ru/main.jpg',
    'https://cms.avgst.ru/facade-1.jpg',
    'https://cms.avgst.ru/facade-2.jpg',
    'https://cms.avgst.ru/facade-3.jpg',
    'https://cms.avgst.ru/int-1.jpg',
    'https://cms.avgst.ru/int-2.jpg',
    'https://cms.avgst.ru/int-3.jpg',
    'https://cms.avgst.ru/plan.jpg',
  ])
})

test('vk yml keeps cash from-price, at most two params and no html leftovers', () => {
  const result = catalogVkYml([p({ searchDescription: 'Дом <b>тёплый</b> & уютный' })], [price], new Date('2026-11-16T10:00:00Z'), 'https://cms.avgst.ru', 'cash-nn')
  assert.equal(result.count, 1)
  assert.match(result.xml, /<price>2864000<\/price>/)
  assert.match(result.xml, /Дом тёплый &amp; уютный/)
  assert.doesNotMatch(result.xml, /<b>/)
  assert.equal([...result.xml.matchAll(/<param /g)].length, 2)
  assert.equal([...result.xml.matchAll(/<picture>/g)].length, 8)
  assert.match(result.xml, /plan\.jpg<\/picture>\n      <name>/)
})

test('vk feed url and endpoint only for cash nn/msk', async () => {
  const previous = process.env.CMS_YML_FEED_TOKEN
  const previousUrl = process.env.CMS_PUBLIC_URL
  process.env.CMS_YML_FEED_TOKEN = 'feed-token-for-tests-32chars-min!!'
  process.env.CMS_PUBLIC_URL = 'https://cms.avgst.ru'
  try {
    assert.ok(ymlFeedUrl('cash-nn', 'vk')?.includes('channel=vk'))
    assert.equal(ymlFeedUrl('cashless-nn', 'vk'), null)
    assert.equal(ymlFeedUrl('cashless-dealer', 'vk'), null)
    const calls: Record<string, unknown>[] = []
    const req = {
      url: 'http://cms.test/api/projects/yml?kind=cash-nn&channel=vk&token=feed-token-for-tests-32chars-min!!',
      payload: {
        find: async (args: Record<string, unknown>) => {
          calls.push(args)
          return { docs: args.collection === 'projects' ? [p()] : [price] }
        },
        logger: { error: () => {} },
      },
    } as unknown as PayloadRequest
    const response = await projectYmlFeedEndpoint.handler(req)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Disposition'), null)
    const body = await response.text()
    assert.match(body, /barnhouse-76/)
    assert.match(body, /<picture>/)
    assert.ok(calls.some(call => call.collection === 'projects' && call.depth === 2))
    const denied = await projectYmlFeedEndpoint.handler({
      ...req,
      url: 'http://cms.test/api/projects/yml?kind=cashless-nn&channel=vk&token=feed-token-for-tests-32chars-min!!',
    } as unknown as PayloadRequest)
    assert.equal(denied.status, 400)
  } finally {
    if (previous === undefined) delete process.env.CMS_YML_FEED_TOKEN
    else process.env.CMS_YML_FEED_TOKEN = previous
    if (previousUrl === undefined) delete process.env.CMS_PUBLIC_URL
    else process.env.CMS_PUBLIC_URL = previousUrl
  }
})

test('VK Moscow feed uses Moscow links and keeps CMS media', () => {
  const result = catalogVkYml([p()], [{ ...price, region: 'cash-msk' }], new Date(), 'https://cms.avgst.ru', 'cash-msk')
  assert.equal(result.count, 1)
  assert.ok(result.xml.includes('<url>https://msk.avgst.ru</url>'))
  assert.ok(result.xml.includes('<url>https://msk.avgst.ru/catalog/barnhouse-76</url>'))
  assert.ok(result.xml.includes('<picture>https://cms.avgst.ru/main.jpg</picture>'))
  assert.ok(result.xml.includes('<price>2864000</price>'))
})

test('vk feed takes cash low for modular and cash middle for frame', () => {
  const modular = catalogVkYml(
    [p({ id: 1, technologyBadge: 'Модульный' })],
    [
      { project: 1, configuration: 'low', region: 'cash-nn', price: 3904000 } as ProjectPrice,
      { project: 1, configuration: 'middle', region: 'cash-nn', price: 5062000 } as ProjectPrice,
      { project: 1, configuration: 'low', region: 'cashless-nn', price: 4164000 } as ProjectPrice,
    ],
    new Date(), 'https://cms.avgst.ru', 'cash-nn',
  )
  assert.match(modular.xml, /<price>3904000<\/price>/)
  const frame = catalogVkYml(
    [p({ id: 2, slug: 'a-frame-52', name: 'А-фрейм 52', technologyBadge: 'Каркасный' })],
    [
      { project: 2, configuration: 'low', region: 'cash-nn', price: 788000 } as ProjectPrice,
      { project: 2, configuration: 'middle', region: 'cash-nn', price: 1399000 } as ProjectPrice,
      { project: 2, configuration: 'middle', region: 'cashless-nn', price: 1555000 } as ProjectPrice,
    ],
    new Date(), 'https://cms.avgst.ru', 'cash-nn',
  )
  assert.match(frame.xml, /<price>1399000<\/price>/)
})
