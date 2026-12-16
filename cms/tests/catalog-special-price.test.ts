import assert from 'node:assert/strict'
import test from 'node:test'
import type { PayloadRequest } from 'payload'
import { projectCatalogEndpoint } from '../src/collections/project-catalog-endpoint'
import { catalogDisplayPrice, catalogDisplayPrices } from '../../src/lib/catalog/display-price'
import { FixtureCatalogProvider } from '../../src/lib/catalog/fixture-provider'
import { sortCatalog } from '../../src/lib/catalog/order'
import { resolveProjectPrice } from '../../src/lib/mortgage/projects'
import type { CatalogProject } from '../../src/lib/catalog/types'

test('catalog API: cashless for mortgage, cash for «от»; frame middle / modular low; no dealers', async () => {
  const previous = process.env.CMS_SITE_API_KEY
  process.env.CMS_SITE_API_KEY = 'catalog-special-test-00000000000000'
  const framePrices = [['cashless-nn', 5000000], ['cashless-msk', 6000000], ['cash-nn', 4000000], ['cash-msk', 4800000], ['cashless-dealer', 111111], ['cash-dealer', 222222]].map(([region, price]) => ({ project: 1, configuration: 'middle', region, price }))
  const modularPrices = [['cashless-nn', 3000000], ['cashless-msk', 3600000], ['cash-nn', 2700000], ['cash-msk', 3200000],
    ['cashless-nn', 5000000], ['cash-nn', 4000000]].map((row, index) => ({
    project: 2, configuration: index < 4 ? 'low' : 'middle', region: row[0], price: row[1],
  }))
  try {
    const response = await projectCatalogEndpoint.handler({ url: 'https://cms.example/api/projects/catalog', headers: new Headers({ authorization: `Bearer ${process.env.CMS_SITE_API_KEY}` }), payload: { find: async ({ collection }: { collection: string }) => ({ docs: collection === 'projects' ? [
      { id: 1, slug: 'house', name: 'House', recordType: 'project', technologyBadge: 'Каркасный', areaValue: 100, floorsValue: 1, bedrooms: 2, bathrooms: 1 },
      { id: 2, slug: 'mod', name: 'Mod', recordType: 'project', technologyBadge: 'Модульный', areaValue: 80, floorsValue: 1, bedrooms: 2, bathrooms: 1 },
    ] : [...framePrices, ...modularPrices] }) } } as unknown as PayloadRequest)
    assert.equal(response.status, 200)
    const body = await response.json()
    const frame = body.items[0] as CatalogProject
    const modular = body.items[1] as CatalogProject
    assert.deepEqual(frame.regionalPrices, { nn: 5000000, msk: 6000000 })
    assert.deepEqual(frame.regionalSpecialPrices, { nn: 4000000, msk: 4800000 })
    assert.equal(frame.priceAmount, 5000000)
    assert.match(frame.priceLabel, /от 4[\s\u00a0]000[\s\u00a0]000/)
    assert.equal(resolveProjectPrice(frame), 5000000)
    assert.equal(catalogDisplayPrice(frame), 4000000)
    assert.equal(catalogDisplayPrice(frame, 'msk'), 4800000)
    assert.deepEqual(modular.regionalPrices, { nn: 3000000, msk: 3600000 })
    assert.deepEqual(modular.regionalSpecialPrices, { nn: 2700000, msk: 3200000 })
    assert.equal(modular.priceAmount, 3000000)
    assert.equal(catalogDisplayPrice(modular), 2700000)
    assert.doesNotMatch(JSON.stringify(body), /dealer|111111|222222/)
  } finally {
    if (previous === undefined) delete process.env.CMS_SITE_API_KEY
    else process.env.CMS_SITE_API_KEY = previous
  }
})

test('filtering and ordering use the cash «от» price', async () => {
  const a = { id: 'a', areaValue: 100, priceAmount: 5000000, regionalPrices: { nn: 5000000, msk: 6000000 }, regionalSpecialPrices: { nn: 4000000, msk: 4800000 } } as CatalogProject
  const b = { id: 'b', areaValue: 100, priceAmount: 4500000, regionalPrices: { nn: 4500000, msk: 5200000 }, regionalSpecialPrices: { nn: 3500000, msk: 4200000 } } as CatalogProject
  const cheap = { id: 'cheap', areaValue: 100, priceAmount: 3000000, regionalPrices: { nn: 3000000, msk: 3000000 }, regionalSpecialPrices: { nn: 2500000, msk: 2500000 } } as CatalogProject
  const noMsk = { id: 'no-msk', areaValue: 100, priceAmount: null, regionalPrices: { nn: 3000000 }, regionalSpecialPrices: { nn: 2800000 } } as CatalogProject
  assert.equal(catalogDisplayPrice(noMsk, 'msk'), null)
  for (const price of [0, -1, NaN, Infinity]) assert.equal(catalogDisplayPrice({ ...a, regionalSpecialPrices: { nn: price } }), null)
  const provider = new FixtureCatalogProvider([a, b, cheap, noMsk])
  assert.deepEqual((await provider.list({ siteCode: 'avgst', region: 'msk', filters: { price: { max: 4300000 } } })).items.map(p => p.id), ['b', 'cheap'])
  const board = [a, b, cheap].map(p => ({ ...p, regionalPrices: catalogDisplayPrices(p), priceAmount: catalogDisplayPrice(p) }))
  assert.deepEqual(sortCatalog(board, 'price-asc', 'nn').map(p => p.id), ['cheap', 'b', 'a'])
  assert.deepEqual(sortCatalog(board, 'price-asc', 'msk').map(p => p.id), ['cheap', 'b', 'a'])
  const ready = { ...a, readyHome: { salePrice: 7000000 } } as CatalogProject
  assert.equal(catalogDisplayPrice(ready, 'msk'), 7000000)
})
