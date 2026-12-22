import assert from 'node:assert/strict'
import test from 'node:test'
import { ensureFamilyMortgageContent } from '../src/seed/ensure-family-mortgage-content'
import { familyMortgageContent } from '../../src/lib/mortgage/cms-content'

type Row = { component: { relationTo: string; value: number } }
type Block = { id: number; key: string; title: string; source: string; exportName: string; defaults: Record<string, unknown>; parts: { key: string; text?: string; href?: string; textMore?: string }[] }
type Page = { id: number; route: string; layout: Row[] }

function fakePayload(page: Page, blocks: Block[] = [], versions: { version: { _status: string } }[] = []) {
  const created: Block[] = []
  const updates: { collection: string; id: number; data: Record<string, unknown>; draft?: boolean }[] = []
  let nextId = 500
  const payload = {
    find: async ({ collection, where }: { collection: string; where?: { key?: { equals: string }; id?: { in: number[] } } }) => {
      if (collection === 'pages') return { docs: [{ ...page, layout: [...page.layout] }] }
      if (where?.id?.in) return { docs: blocks.filter(block => where.id!.in.includes(block.id)).map(block => ({ ...block })) }
      const key = where?.key?.equals
      return { docs: blocks.filter(block => block.key === key).map(block => ({ ...block })) }
    },
    create: async ({ data }: { data: Block }) => {
      const block = { ...data, id: nextId++ }
      blocks.push(block)
      created.push(block)
      return block
    },
    update: async ({ collection, id, data, draft }: { collection: string; id: number; data: Record<string, unknown>; draft?: boolean }) => {
      updates.push({ collection, id, data, draft })
      return { id }
    },
    findVersions: async () => ({ docs: versions }),
  }
  return { payload, created, updates }
}

test('seed creates one scoped block per component with named parts and a draft layout row for each', async () => {
  // Макет audit21: общая «Ипотечная программа» без скоупа и футер. Общая строка
  // заменяется страничной, футер остаётся.
  const shared: Block[] = [
    { id: 100, key: 'MortgageProgramPage', title: 'Ипотечная программа', source: 'src/components/mortgage-program-page.tsx', exportName: 'MortgageProgramPage', defaults: {}, parts: [] },
    { id: 101, key: 'footer', title: 'Футер', source: 'src/components/site-chrome.tsx', exportName: 'SiteChrome', defaults: {}, parts: [] },
  ]
  const page: Page = { id: 12, route: '/family-mortgage', layout: [{ component: { relationTo: 'blocks', value: 100 } }, { component: { relationTo: 'blocks', value: 101 } }] }
  const { payload, created, updates } = fakePayload(page, shared)
  await ensureFamilyMortgageContent(payload as never)

  assert.equal(created.length, Object.keys(familyMortgageContent).length)
  for (const block of created) {
    assert.match(block.key, /-page-12$/)
    assert.equal(block.defaults.contentBinding, 'react')
    assert.equal(block.defaults.contentScope, '/family-mortgage')
    assert.ok(block.parts.length > 0)
    for (const part of block.parts) assert.ok(part.key.startsWith(`${block.key}.content.`))
  }

  const hero = created.find(block => block.key === 'PageHero-page-12')!
  assert.equal(hero.title, 'Главный экран')
  assert.equal(hero.parts.find(part => part.key.endsWith('.heroTitle'))?.text, familyMortgageContent.PageHero.find(field => field.key === 'heroTitle')?.text)
  assert.equal(hero.parts.find(part => part.key === 'PageHero-page-12.content.heroImage.image')?.textMore, familyMortgageContent.PageHero.find(field => field.key === 'heroImage.image')?.image)

  const layout = updates.find(update => update.collection === 'pages')
  assert.equal(layout?.draft, true)
  const rows = layout?.data.layout as Row[]
  const order = ['PageHero', 'MortgageProgramPage', 'FinanceLeadCard-finance3', 'MortgageWhoFits', 'LeadReveal-instance-mortgage-consultation', 'MortgageFaq']
  const expected = order.map(component => created.find(block => block.key === `${component}-page-12`)!.id)
  // Общая «Ипотечная программа» (100) заменена страничной, футер (101) сохранён.
  assert.deepEqual(rows.map(row => row.component.value), [...expected, 101])
})

test('a second start keeps existing blocks and does not duplicate layout rows', async () => {
  const page: Page = { id: 12, route: '/family-mortgage', layout: [{ component: { relationTo: 'blocks', value: 101 } }] }
  const { payload, created, updates } = fakePayload(page, [], [{ version: { _status: 'draft' } }])
  await ensureFamilyMortgageContent(payload as never)
  await ensureFamilyMortgageContent(payload as never)
  assert.equal(created.length, Object.keys(familyMortgageContent).length)
  assert.equal(updates.filter(update => update.collection === 'pages').length, 0)
})

test('an initialized block keeps the parts an editor left, and a foreign draft stays untouched', async () => {
  const block: Block = {
    id: 9, key: 'PageHero-page-12', title: 'Главный экран', source: 'src/components/page-hero.tsx', exportName: 'PageHero',
    defaults: { contentBinding: 'react', contentScope: '/family-mortgage' },
    parts: [{ key: 'PageHero-page-12.content.heroTitle', text: 'Правка редактора' }],
  }
  const page: Page = { id: 12, route: '/family-mortgage', layout: [{ component: { relationTo: 'blocks', value: 9 } }, { component: { relationTo: 'blocks', value: 101 } }] }
  const { payload, updates } = fakePayload(page, [block], [{ version: { _status: 'draft' } }])
  await ensureFamilyMortgageContent(payload as never)

  const blockUpdate = updates.find(update => update.collection === 'blocks' && update.id === 9)
  assert.deepEqual(blockUpdate?.data.parts, block.parts)
  assert.equal(updates.filter(update => update.collection === 'pages').length, 0)
})
