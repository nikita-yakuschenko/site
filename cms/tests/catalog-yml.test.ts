import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import type { Project, ProjectPrice } from '../src/payload-types'
import type { PayloadRequest } from 'payload'
import { catalogYml } from '../src/config/catalog-yml'
import { projectYmlEndpoint, projectYmlFeedEndpoint, ymlFeedUrl } from '../src/collections/project-yml-endpoint'
const p = (overrides = {}) => ({ id: 1, name: 'Дом & <лес> "уют"', slug: 'house-1', _status: 'published', technologyBadge: 'Модульный', areaValue: 42, bedrooms: 0, bathrooms: 1, floorsValue: 1, imageUrl: '/house.jpg?a=1&b=2', priceAmount: 3000000, ...overrides }) as Project
const price = { project: 1, configuration: 'low', region: 'cash-nn', price: 4500000 } as ProjectPrice

test('125 offers parse as XML, IDs unique, prices positive, categories and links valid', () => {
  const projects = Array.from({ length: 125 }, (_, i) => p({ id: i + 1, slug: `house-${i + 1}`, technologyBadge: i % 2 ? 'Панельно-каркасный' : 'Модульный' }))
  const prices = projects.map(project => ({
    project: project.id,
    configuration: project.technologyBadge === 'Модульный' ? 'low' : 'middle',
    region: 'cash-nn',
    price: 4500000,
  } as ProjectPrice))
  const result = catalogYml(projects, prices, new Date('2026-10-20T10:05:00Z'))
  assert.equal(result.count, 125)
  assert.match(result.xml, /date="2026-10-20 13:05"/)
  assert.match(result.xml, /<price>4500000</)
  execFileSync('python', ['-c', `import sys,xml.etree.ElementTree as E; r=E.fromstring(sys.stdin.read()); assert r.tag=='yml_catalog'; o=r.findall('./shop/offers/offer'); assert len(o)==125; assert len({x.attrib['id'] for x in o})==125; assert all(float(x.findtext('price'))>0 and x.findtext('categoryId') in ('1','2') and x.findtext('url').startswith('https://avgst.ru/catalog/') for x in o); assert o[0].findtext('name')=='Дом & <лес> "уют"'`], { input: result.xml, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } })
})
test('drafts excluded, invalid offers counted, optional values omitted, duplicates rejected', () => {
  // id=3 без наличной цены → отсев; id=4 без картинки → отсев. Черновик в skipped не входит.
  const rows = [1, 4, 5].map(id => ({ project: id, configuration: 'low', region: 'cash-nn', price: 3000000 } as ProjectPrice))
  const result = catalogYml([p(), p({ id: 2, _status: 'draft' }), p({ id: 3, priceAmount: 0 }), p({ id: 4, imageUrl: null }), p({ id: 5, bedrooms: null, bathrooms: null, areaValue: null })], rows)
  assert.equal(result.count, 2)
  assert.equal(result.skipped, 2)
  assert.match(result.xml, /name="Количество спален">0</)
  assert.doesNotMatch(result.xml, /undefined|null|Размеры/)
  assert.throws(() => catalogYml([p(), p()], [price, { ...price, project: 1 }]), /идентификатор/)
})
test('feed uses cash from-configuration; ready-home keeps sale price', () => {
  // Без строк project-prices нал не подставляется из configurations (там часто безнал).
  assert.equal(catalogYml([p({ configurations: [{ key: 'low', price: 1 }, { key: 'middle', price: 200 }] })], []).count, 0)
  assert.match(catalogYml(
    [p({ technologyBadge: 'Каркасный', configurations: [{ key: 'low', price: 1 }, { key: 'middle', price: 200 }] })],
    [{ project: 1, configuration: 'middle', region: 'cash-nn', price: 1399000 } as ProjectPrice],
  ).xml, /<price>1399000</)
  assert.match(catalogYml(
    [p({ configurations: [{ key: 'low', price: 1 }, { key: 'middle', price: 200 }] })],
    [{ project: 1, configuration: 'low', region: 'cash-nn', price: 3904000 } as ProjectPrice],
  ).xml, /<price>3904000</)
  assert.match(catalogYml([p({ recordType: 'ready-home', readyHome: { salePrice: 123 } })], [price]).xml, /<price>123</)
})
function request(user: unknown, blocked = false) {
  const calls: Record<string, unknown>[] = []
  const req = { user, payload: {
    findByID: async () => ({ role: 'viewer', isBlocked: blocked }),
    find: async (args: Record<string, unknown>) => { calls.push(args); return { docs: args.collection === 'projects' ? [p()] : [price] } },
    logger: { error: () => {} },
  } } as unknown as PayloadRequest
  return { req, calls }
}
test('anonymous and blocked staff denied before catalogue read', async () => {
  for (const [user, blocked] of [[null, false], [{ id: 1, collection: 'users' }, true]] as const) {
    const { req, calls } = request(user, blocked)
    assert.equal((await projectYmlEndpoint.handler(req)).status, 403)
    assert.equal(calls.length, 0)
  }
})
test('authorized endpoint requests live published documents, all pages, enforced access', async () => {
  const { req, calls } = request({ id: 1, collection: 'users' })
  const response = await projectYmlEndpoint.handler(req)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Content-Disposition'), 'attachment; filename="avgst-catalog.yml"')
  assert.equal(response.headers.get('X-Export-Count'), '1')
  assert.equal(calls[0].draft, false)
  assert.deepEqual(calls[0].where, { _status: { equals: 'published' } })
  assert.ok(calls.every(call => call.pagination === false && call.overrideAccess === false))
})

test('live published values are used when a newer draft exists', async () => {
  const { req } = request({ id: 1, collection: 'users' })
  req.payload.find = (async (args: { collection: string; draft?: boolean }) => ({
    docs: args.collection === 'projects'
      ? [p({ name: args.draft === false ? 'Опубликованное название' : 'Черновая правка' })]
      : [price],
  })) as typeof req.payload.find
  const response = await projectYmlEndpoint.handler(req)
  const body = await response.text()
  assert.match(body, /Опубликованное название/)
  assert.doesNotMatch(body, /Черновая правка/)
})

test('empty feed and database errors return understandable errors', async () => {
  const { req } = request({ id: 1, collection: 'users' })
  req.payload.find = (async () => ({ docs: [] })) as unknown as typeof req.payload.find
  assert.equal((await projectYmlEndpoint.handler(req)).status, 422)
  req.payload.find = async () => { throw new Error('private database details') }
  const response = await projectYmlEndpoint.handler(req)
  assert.equal(response.status, 500)
  assert.doesNotMatch(await response.text(), /private database details/)
})


test('collections follow offers and link only exported published projects', () => {
  const rows = [
    { project: 1, configuration: 'low', region: 'cash-nn', price: 3000000 } as ProjectPrice,
    { project: 2, configuration: 'middle', region: 'cash-nn', price: 3000000 } as ProjectPrice,
  ]
  const result = catalogYml([p(), p({ id: 2, technologyBadge: 'Панельно-каркасный' })], rows)
  execFileSync('python', ['-c', `import sys,xml.etree.ElementTree as E; s=E.fromstring(sys.stdin.read()).find('shop'); c=s.find('collections'); assert list(s).index(c)>list(s).index(s.find('offers')); ids={x.attrib['id'] for x in c}; assert ids=={'all-houses','modular-houses','frame-houses'}; assert all(x.findtext('name') and x.findtext('description') and x.findtext('picture') and x.findtext('url').startswith('https://avgst.ru/catalog') for x in c); o=s.findall('./offers/offer'); assert [x.text for x in o[0].findall('collectionId')]==['all-houses','modular-houses']; assert [x.text for x in o[1].findall('collectionId')]==['all-houses','frame-houses']; assert all(x.text in ids for v in o for x in v.findall('collectionId')); assert c[1].findtext('url')=='https://avgst.ru/catalog?tech=modular'; assert c[2].findtext('url')=='https://avgst.ru/catalog?tech=panel'; assert c[0].findtext('picture').endswith('?a=1&b=2')`], { input: result.xml, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } })
  const onlyModular = catalogYml(
    [p(), p({ id: 2, technologyBadge: 'Панельно-каркасный', _status: 'draft' }), p({ id: 3, technologyBadge: 'Панельно-каркасный', priceAmount: 0 })],
    [{ project: 1, configuration: 'low', region: 'cash-nn', price: 3000000 } as ProjectPrice],
  )
  assert.doesNotMatch(onlyModular.xml, /frame-houses/)
  assert.doesNotMatch(catalogYml([], []).xml, /<collection id=/)
})


test('offer description uses CMS text, escapes XML and falls back to actual specifications', () => {
  assert.match(catalogYml([p({ searchDescription: 'Описание & <тест>', description: 'Старое' })], [price]).xml, /<description>Описание &amp; &lt;тест&gt;<\/description>/)
  assert.match(catalogYml([p({ description: 'Описание из CMS' })], [price]).xml, /<description>Описание из CMS<\/description>/)
  const fallback = catalogYml([p({ bathrooms: null })], [price]).xml
  assert.match(fallback, /Площадь: 42 м²\. Этажей: 1\. Спален: 0\./)
  assert.doesNotMatch(fallback, /Санузлов:/)
})

function feedRequest(url: string) {
  const calls: Record<string, unknown>[] = []
  const req = {
    url,
    user: null,
    payload: {
      find: async (args: Record<string, unknown>) => { calls.push(args); return { docs: args.collection === 'projects' ? [p()] : [price] } },
      logger: { error: () => {} },
    },
  } as unknown as PayloadRequest
  return { req, calls }
}

test('yml feed rejects missing or wrong token before catalogue read', async () => {
  const previous = process.env.CMS_YML_FEED_TOKEN
  process.env.CMS_YML_FEED_TOKEN = 'feed-token-for-tests-32chars-min!!'
  try {
    for (const url of ['http://cms.test/api/projects/yml?kind=cash-nn', 'http://cms.test/api/projects/yml?kind=cash-nn&token=wrong']) {
      const { req, calls } = feedRequest(url)
      assert.equal((await projectYmlFeedEndpoint.handler(req)).status, 401)
      assert.equal(calls.length, 0)
    }
  } finally {
    if (previous === undefined) delete process.env.CMS_YML_FEED_TOKEN
    else process.env.CMS_YML_FEED_TOKEN = previous
  }
})

test('yml feed serves inline XML for a valid token and kind', async () => {
  const previous = process.env.CMS_YML_FEED_TOKEN
  const previousUrl = process.env.CMS_PUBLIC_URL
  process.env.CMS_YML_FEED_TOKEN = 'feed-token-for-tests-32chars-min!!'
  process.env.CMS_PUBLIC_URL = 'https://cms.avgst.ru'
  try {
    const { req, calls } = feedRequest('http://cms.test/api/projects/yml?kind=cash-nn&token=feed-token-for-tests-32chars-min!!')
    const response = await projectYmlFeedEndpoint.handler(req)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'), 'application/xml; charset=utf-8')
    assert.equal(response.headers.get('Content-Disposition'), null)
    assert.equal(response.headers.get('X-Export-Count'), '1')
    assert.match(await response.text(), /<yml_catalog/)
    assert.ok(calls.every(call => call.overrideAccess === true))
    assert.equal(ymlFeedUrl('cash-nn'), 'https://cms.avgst.ru/api/projects/yml?kind=cash-nn&token=feed-token-for-tests-32chars-min%21%21')
  } finally {
    if (previous === undefined) delete process.env.CMS_YML_FEED_TOKEN
    else process.env.CMS_YML_FEED_TOKEN = previous
    if (previousUrl === undefined) delete process.env.CMS_PUBLIC_URL
    else process.env.CMS_PUBLIC_URL = previousUrl
  }
})

test('yml feed rejects unknown price kind', async () => {
  const previous = process.env.CMS_YML_FEED_TOKEN
  process.env.CMS_YML_FEED_TOKEN = 'feed-token-for-tests-32chars-min!!'
  try {
    const { req, calls } = feedRequest('http://cms.test/api/projects/yml?kind=dealer-extra&token=feed-token-for-tests-32chars-min!!')
    assert.equal((await projectYmlFeedEndpoint.handler(req)).status, 400)
    assert.equal(calls.length, 0)
  } finally {
    if (previous === undefined) delete process.env.CMS_YML_FEED_TOKEN
    else process.env.CMS_YML_FEED_TOKEN = previous
  }
})

test('Direct Moscow feed variants use Moscow links and keep CMS media', () => {
  for (const kind of ['cashless-msk', 'cash-msk'] as const) {
    const result = catalogYml([p()], [{ ...price, region: kind }], new Date(), 'https://cms.avgst.ru', kind)
    assert.equal(result.count, 1)
    assert.ok(result.xml.includes('<url>https://msk.avgst.ru</url>'))
    assert.ok(result.xml.includes('<url>https://msk.avgst.ru/catalog/house-1</url>'))
    assert.ok(result.xml.includes('<url>https://msk.avgst.ru/catalog?tech=modular</url>'))
    assert.ok(result.xml.includes('<picture>https://cms.avgst.ru/house.jpg?a=1&amp;b=2</picture>'))
    assert.ok(result.xml.includes('<price>4500000</price>'))
  }
})

test('direct feed picks cash low for modular and cash middle for frame', () => {
  const modular = catalogYml(
    [p({ id: 1, technologyBadge: 'Модульный' })],
    [
      { project: 1, configuration: 'low', region: 'cash-nn', price: 3904000 } as ProjectPrice,
      { project: 1, configuration: 'middle', region: 'cash-nn', price: 5062000 } as ProjectPrice,
      { project: 1, configuration: 'low', region: 'cashless-nn', price: 4164000 } as ProjectPrice,
    ],
  )
  assert.match(modular.xml, /<price>3904000<\/price>/)
  const frame = catalogYml(
    [p({ id: 2, slug: 'a-frame-52', name: 'А-фрейм 52', technologyBadge: 'Каркасный' })],
    [
      { project: 2, configuration: 'low', region: 'cash-nn', price: 788000 } as ProjectPrice,
      { project: 2, configuration: 'middle', region: 'cash-nn', price: 1399000 } as ProjectPrice,
      { project: 2, configuration: 'middle', region: 'cashless-nn', price: 1555000 } as ProjectPrice,
    ],
  )
  assert.match(frame.xml, /<price>1399000<\/price>/)
})

test('saved regional links and canonical cash links export the same offers for both channels', async () => {
  const previous = process.env.CMS_YML_FEED_TOKEN
  const token = 'feed-token-for-tests-32chars-min!!'
  process.env.CMS_YML_FEED_TOKEN = token
  try {
    for (const channel of ['direct', 'vk'] as const) {
      for (const region of ['nn', 'msk'] as const) {
        const url = new URL('https://cms.test/api/projects/yml')
        url.searchParams.set('token', token)
        if (channel === 'vk') url.searchParams.set('channel', channel)
        const cash = region === 'nn' ? 4500000 : 4900000
        const rows = [
          { ...price, region: `cash-${region}`, price: cash },
          { ...price, region: `cashless-${region}`, price: 6000000 },
        ]
        let savedOffers = ''
        for (const kind of [region, `cash-${region}`]) {
          url.searchParams.set('kind', kind)
          const { req, calls } = feedRequest(url.href)
          req.payload.find = (async (args: Record<string, unknown>) => {
            calls.push(args)
            return { docs: args.collection === 'projects' ? [p()] : rows }
          }) as typeof req.payload.find
          const response = await projectYmlFeedEndpoint.handler(req)
          assert.equal(response.status, 200, `${channel}/${kind}`)
          assert.equal(response.headers.get('X-Export-Count'), '1')
          assert.deepEqual(calls[1].where, {
            and: [{ region: { equals: `cash-${region}` } }, { configuration: { in: ['kit', 'low', 'middle'] } }],
          })
          const body = await response.text()
          const host = region === 'msk' ? 'msk.avgst.ru' : 'avgst.ru'
          assert.ok(body.includes(`<url>https://${host}/catalog/house-1</url>`))
          assert.ok(body.includes(`<price>${cash}</price>`))
          assert.doesNotMatch(body, /<price>6000000<\/price>/)
          const offers = body.match(/<offers>[\s\S]*?<\/offers>/)?.[0]
          assert.ok(offers)
          assert.match(offers, /<offer id="1"/)
          if (kind === region) savedOffers = offers
          else assert.equal(offers, savedOffers)
        }
      }
    }
  } finally {
    if (previous === undefined) delete process.env.CMS_YML_FEED_TOKEN
    else process.env.CMS_YML_FEED_TOKEN = previous
  }
})

test('advertising links are not generated or served for non-advertising price kinds', async () => {
  const previous = process.env.CMS_YML_FEED_TOKEN
  const token = 'feed-token-for-tests-32chars-min!!'
  process.env.CMS_YML_FEED_TOKEN = token
  try {
    for (const channel of ['direct', 'vk'] as const) {
      for (const kind of ['cashless-nn', 'cashless-msk', 'cashless-dealer', 'cash-dealer'] as const) {
        assert.equal(ymlFeedUrl(kind, channel), null)
        const url = new URL('https://cms.test/api/projects/yml')
        url.search = new URLSearchParams({ kind, channel, token }).toString()
        const { req, calls } = feedRequest(url.href)
        assert.equal((await projectYmlFeedEndpoint.handler(req)).status, 400)
        assert.equal(calls.length, 0)
      }
    }
  } finally {
    if (previous === undefined) delete process.env.CMS_YML_FEED_TOKEN
    else process.env.CMS_YML_FEED_TOKEN = previous
  }
})
