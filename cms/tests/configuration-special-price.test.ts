import assert from 'node:assert/strict'
import test from 'node:test'
import type { PayloadRequest } from 'payload'
import { projectConfigurationsEndpoint } from '../src/collections/project-configurations-endpoint'
import { normalizeConfigurations } from '../src/config/project-configurations'
import { configurationTiers } from '../../src/lib/catalog/project-configurations-data'
import { displayedTierPrice, tiersForRegion } from '../../src/lib/catalog/tiers'
import { monthlyPaymentForProject } from '../../src/lib/mortgage'

test('configuration UI shows cash; mortgage uses cashless', () => {
  const data = normalizeConfigurations([], 'Каркасный').map(row => ({
    ...row, price: 5000000,
    regionalPrices: { nn: 5000000, msk: 6000000 },
    specialPrices: { nn: 4000000, msk: 4800000 },
  }))
  const tiers = configurationTiers(data, 'Каркасный')!
  const nn = tiersForRegion(tiers, 'nn')[1]!
  assert.equal(nn.price, 5000000)
  assert.equal(displayedTierPrice(nn), 4000000)
  assert.equal(monthlyPaymentForProject({ propertyPrice: nn.price, region: 'nn' }), monthlyPaymentForProject({ propertyPrice: 5000000, region: 'nn' }))
  assert.notEqual(displayedTierPrice(nn), nn.price)
  const msk = tiersForRegion(tiers, 'msk')[1]!
  assert.equal(msk.price, 6000000)
  assert.equal(displayedTierPrice(msk), 4800000)
  assert.equal(tiers[2]!.id, 'high')
  assert.equal(tiers[2]!.name, 'Жилой дом')
  assert.equal(configurationTiers(normalizeConfigurations([], 'Модульный'), 'Модульный')![1]!.name, 'Проектная')
})

test('configuration API publishes customer special prices separately and excludes both dealer prices', async () => {
  const previous = process.env.CMS_SITE_API_KEY
  process.env.CMS_SITE_API_KEY = 'special-prices-test-key-000000000000'
  const prices = [['cashless-nn', 5000000], ['cashless-msk', 6000000], ['cash-nn', 4000000], ['cash-msk', 4800000], ['cashless-dealer', 111111], ['cash-dealer', 222222]].map(([region, price]) => ({ configuration: 'middle', region, price }))
  try {
    const response = await projectConfigurationsEndpoint.handler({
      url: 'https://cms.example/api/projects/configurations?slug=house',
      headers: new Headers({ authorization: `Bearer ${process.env.CMS_SITE_API_KEY}` }),
      payload: { find: async ({ collection }: { collection: string }) => ({ docs: collection === 'projects' ? [{ id: 1, technologyBadge: 'Каркасный', configurations: normalizeConfigurations([], 'Каркасный') }] : collection === 'project-prices' ? prices : [] }) },
    } as unknown as PayloadRequest)
    assert.equal(response.status, 200)
    const body = await response.json()
    const standard = body.configurations.find((row: { key: string }) => row.key === 'middle')
    assert.deepEqual(standard.regionalPrices, { nn: 5000000, msk: 6000000 })
    assert.deepEqual(standard.specialPrices, { nn: 4000000, msk: 4800000 })
    assert.doesNotMatch(JSON.stringify(body), /dealer|111111|222222/)
  } finally {
    if (previous === undefined) delete process.env.CMS_SITE_API_KEY
    else process.env.CMS_SITE_API_KEY = previous
  }
})
