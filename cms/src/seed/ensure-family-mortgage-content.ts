import type { Payload } from 'payload'
import { blockTitles } from '../config/block-titles'
import { familyMortgageContent } from '../../../src/lib/mortgage/cms-content'

const route = '/family-mortgage'

/** Исходники блоков — те же компоненты, что страница рендерит сейчас. */
const sources: Record<string, string> = {
  PageHero: 'src/components/page-hero.tsx',
  MortgageProgramPage: 'src/components/mortgage-program-page.tsx',
  MortgageWhoFits: 'src/components/mortgage-who-fits.tsx',
  MortgageFaq: 'src/components/mortgage-faq.tsx',
  LeadReveal: 'src/components/lead-reveal.tsx',
  FinanceLeadCard: 'src/components/finance-lead-card.tsx',
}

/** Порядок строк в макете: сверху вниз, как блоки стоят на странице. */
const order = [
  'PageHero',
  'MortgageProgramPage',
  ...Object.keys(familyMortgageContent).filter(key => key.startsWith('FinanceLeadCard-')),
  'MortgageWhoFits',
  'LeadReveal-instance-mortgage-consultation',
  'MortgageFaq',
]

type Row = { component?: { relationTo?: string; value?: unknown } }

function rowId(row: Row) {
  const value = row.component?.value
  return String(typeof value === 'object' && value ? (value as { id: unknown }).id : value ?? '')
}

export async function ensureFamilyMortgageContent(payload: Payload) {
  const page = (await payload.find({ collection: 'pages', where: { route: { equals: route } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
  if (!page) return
  const refs = new Map<string, number>()
  for (const [component, fields] of Object.entries(familyMortgageContent)) {
    const key = `${component}-page-${page.id}`
    const base = component.split('-')[0]
    const found = (await payload.find({ collection: 'blocks', where: { key: { equals: key } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
    const current = (found?.defaults || {}) as Record<string, unknown>
    const defaults = { ...current, contentBinding: 'react', contentScope: route }
    const parts = fields.map(field => ({
      key: `${key}.content.${field.key}`,
      title: field.title,
      text: field.text ?? '',
      href: field.href ?? '',
      // Изображение без загрузки в медиа: публичный путь переживает пересборку кадра.
      textMore: field.image ?? '',
    }))
    if (!found) {
      const created = await payload.create({
        collection: 'blocks', overrideAccess: true, depth: 0,
        data: {
          title: blockTitles[base] || base,
          key,
          source: sources[base] || 'src/components/mortgage-page.tsx',
          exportName: base,
          defaults,
          parts,
          _status: 'published',
        },
      })
      refs.set(component, Number(created.id))
      continue
    }
    // Однажды привязанный блок редактор правит сам: недостающие части не возвращаем.
    const initialized = current.contentBinding === 'react' && current.contentScope === route
    const present = new Set((found.parts || []).map(part => part.key))
    const nextParts = initialized ? found.parts || [] : [...(found.parts || []), ...parts.filter(part => !present.has(part.key))]
    await payload.update({
      collection: 'blocks', id: found.id, overrideAccess: true, depth: 0,
      data: { defaults, parts: nextParts },
    })
    refs.set(component, Number(found.id))
  }

  // Макет — только навигация в админке, сайт его не рендерит. Пишем черновиком
  // страницы: опубликованный документ и чужие черновики не трогаем.
  const versions = await payload.findVersions({ collection: 'pages', where: { parent: { equals: page.id } }, sort: '-updatedAt', limit: 1, depth: 0, overrideAccess: true }).catch(() => null)
  const latest = versions?.docs[0]?.version as { layout?: Row[]; _status?: string } | undefined
  if (latest?._status === 'draft') return
  const rows = (Array.isArray(page.layout) ? page.layout : []) as Row[]
  const ours = new Set([...refs.values()].map(id => String(id)))
  // Старые общие строки тех же компонентов заменяются страничными: иначе в
  // макете стоят две «Ипотечные программы», и редактор открывает пустую.
  const bases = new Set(Object.keys(familyMortgageContent).map(component => component.split('-')[0]))
  const rowIds = rows.map(rowId).filter(Boolean)
  const rowBlocks = rowIds.length
    ? (await payload.find({ collection: 'blocks', where: { id: { in: rowIds.map(Number) } }, pagination: false, depth: 0, overrideAccess: true })).docs
    : []
  const baseById = new Map(rowBlocks.map(block => [String(block.id), String(block.key || '').split('-page-')[0]]))
  const kept = rows.filter(row => {
    const id = rowId(row)
    return !ours.has(id) && !bases.has(baseById.get(id) || '')
  })
  const insert = kept.length ? kept.length - 1 : 0
  const added = order.flatMap(component => {
    const id = refs.get(component)
    return id ? [{ component: { relationTo: 'blocks', value: id } }] : []
  })
  await payload.update({
    collection: 'pages', id: page.id, draft: true, overrideAccess: true, depth: 0,
    data: { layout: [...kept.slice(0, insert), ...added, ...kept.slice(insert)] } as never,
  })
}
