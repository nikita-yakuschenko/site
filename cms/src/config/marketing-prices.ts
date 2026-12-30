import { priceConfigurationKeys, type ConfigurationKey } from '../../../src/lib/catalog/configuration-rules'
import { cashKind, cashlessKind, isDealerKind, type PriceKind, type SitePriceRegion } from './price-kinds'
import type { DealerOption } from './price-import'
import type { CatalogTechnology } from '../../../src/lib/catalog/types'

export type MarketingChoice = { projectName: string; sourceName: string; skipped: string[] }
export type MarketingPriceRow = { projectName: string; configuration: ConfigurationKey; region: PriceKind; price: number; dealerOptions?: DealerOption[] }

export type MarketingFileKind = {
  technology: CatalogTechnology
  modular: boolean
  siteRegion: SitePriceRegion | 'dealer'
  cashless: PriceKind
  cash: PriceKind
}

// Имя файла говорит, чьи это цены и какая технология. «Базовая» в файле — средняя комплектация.
export function marketingFileKind(filename: string): MarketingFileKind {
  const name = filename.toLowerCase().replace(/ё/g, 'е')
  const modular = /(^|[^a-zа-я])мд([^a-zа-я]|$)|модул/.test(name)
  const panel = /(^|[^a-zа-я])пкд([^a-zа-я]|$)|панел/.test(name)
  const frame = /ручная[\s_-]+стройка|(^|[^a-zа-я-])каркасн|(^|[^a-zа-я])кд([^a-zа-я]|$)/.test(name)
  if ([modular, panel, frame].filter(Boolean).length !== 1) throw new Error('В имени файла должна быть одна технология: МД, ПКД или каркасные дома / КД / Ручная стройка')
  const technology: CatalogTechnology = modular ? 'modular' : frame ? 'frame' : 'panel'
  if (/дилер/.test(name)) return { technology, modular, siteRegion: 'dealer', cashless: 'cashless-dealer', cash: 'cash-dealer' }
  const moscow = /(^|[^a-zа-я])мск([^a-zа-я]|$)|моск/.test(name)
  const nn = /(^|[^a-zа-я])нн([^a-zа-я]|$)|нижн/.test(name)
  if (moscow === nn) throw new Error('В имени файла должно быть понятно: НН или МСК')
  const siteRegion: SitePriceRegion = moscow ? 'msk' : 'nn'
  return { technology, modular, siteRegion, cashless: cashlessKind(siteRegion), cash: cashKind(siteRegion) }
}

// Скобки в конце — планировка одного и того же дома. «Барн» в файле — это «Барнхаус».
export function priceNameKey(name: string) {
  const base = name.replace(/\s*\([^)]*\)\s*$/u, '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ')
  return base.replace(/^барн(?!хаус)(?=\s|$)/, 'барнхаус')
}

export function priceProjectName(name: string) {
  return priceNameKey(name).replace(/(^|\s)([а-яa-z])/g, (_, space: string, letter: string) => space + letter.toUpperCase())
}

const text = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : ''
const money = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : null
const labelOf = (value: unknown) => text(value).toLowerCase().replace(/ё/g, 'е')

type Quote = { sourceName: string; cashless: Partial<Record<ConfigurationKey, number>>; cash: Partial<Record<ConfigurationKey, number>>; dealerOptions: DealerOption[] }

function score(quote: Quote) {
  const cashless = Object.values(quote.cashless).reduce((sum, price) => sum + price, 0)
  const cash = Object.values(quote.cash).reduce((sum, price) => sum + price, 0)
  return cashless * 1_000_000_000 + cash
}

function kitOf(value: unknown, kind: MarketingFileKind): ConfigurationKey | undefined {
  const label = labelOf(value)
  if (!label) return undefined
  if (isDealerKind(kind.cashless)) {
    return label === 'старт' || label === 'стартовая' ? 'kit' : undefined
  }
  if (kind.modular) {
    if (label === 'стандартная' || label === 'базовая') return 'low'
    if (label === 'проектная' || label === 'расширенная') return 'middle'
    if (label === 'под ключ') return 'high'
    if (label === 'старт' || label === 'стартовая') return 'kit'
    return undefined
  }
  if (label === 'стартовая' || label === 'старт') return 'low'
  if (label === 'базовая' || label === 'стандартная' || label === 'теплый контур') return 'middle'
  if (label === 'проектная' || label === 'расширенная' || label === 'жилой дом' || label === 'под ключ') return 'high'
  return undefined
}

function kitColumns(row: unknown[] | undefined, kind: MarketingFileKind) {
  const columns = new Map<number, ConfigurationKey>()
  ;(row || []).forEach((cell, column) => {
    const kit = kitOf(cell, kind)
    if (!kit) return
    columns.set(column, kit)
  })
  return columns
}

function paymentColumn(row: unknown[] | undefined) {
  return (row || []).findIndex(cell => labelOf(cell) === 'оплата')
}

// Б/Н — безнал, наличные — нал. Колонка «Терраса / навес» в прайс комплектаций не входит.
function paymentTarget(value: unknown): 'cashless' | 'cash' | null {
  const label = labelOf(value).replace(/\s+/g, '')
  if (!label) return null
  if (label === 'б/н' || label === 'бн' || label.startsWith('безнал')) return 'cashless'
  if (label.startsWith('налич')) return 'cash'
  return null
}

// Безнал — «Стоимость дома». Нал — «Стоимость дома за наличный расчёт» или «Специальное предложение».
function priceRowTarget(value: unknown, where: string): 'cashless' | 'cash' | null {
  const label = labelOf(value)
  if (label === 'стоимость дома') return 'cashless'
  if (label === 'стоимость дома за наличный расчет' || /^(?:наличные\s*\(\s*)?специальное предложение\s*\)?$/.test(label)) return 'cash'
  // Незнакомый вариант «стоимости дома» — явная ошибка: молча пропущенная цена хуже отказа.
  if (label.startsWith('стоимость дома')) throw new Error(`${where}: неизвестная строка цены «${text(value)}»`)
  return null
}

function validateKits(sourceName: string, columns: Map<number, ConfigurationKey>, kind: MarketingFileKind, row: unknown[] | undefined, where: string) {
  const allowed = new Set(priceConfigurationKeys(kind.modular))
  for (const [column, kit] of columns) {
    if (!allowed.has(kit)) throw new Error(`${sourceName}: комплектация «${text(row?.[column])}» не используется для этой технологии`)
    if ([...columns.values()].filter(item => item === kit).length > 1) throw new Error(`${where}: «${sourceName}»: комплектация «${text(row?.[column])}» повторяется — импорт не угадывает, какая из них главная`)
  }
  // Нераспознанный столбец между комплектациями пропускаем: соответствие задают названия,
  // а не порядок. Явная ошибка — только если обязательной комплектации нет совсем.
  const required: [ConfigurationKey, string][] = isDealerKind(kind.cashless)
    ? [['kit', 'Старт']]
    : kind.modular
      ? [['low', 'Стандартная'], ['middle', 'Проектная'], ['high', 'Под ключ']]
      : [['low', 'Стартовая'], ['middle', 'Тёплый контур'], ['high', 'Жилой дом']]
  const found = new Set(columns.values())
  const missing = required.filter(([kit]) => !found.has(kit)).map(([, label]) => `«${label}»`)
  if (missing.length) throw new Error(`${where}: «${sourceName}»: не найдена обязательная комплектация ${missing.join(', ')}`)
  if (isDealerKind(kind.cashless) && [...columns.values()].some(kit => kit !== 'kit')) throw new Error(`${sourceName}: у дилера ожидается только комплектация «Старт»`)
}

function finishQuotes(quotes: Quote[], kind: MarketingFileKind) {
  if (!quotes.length) throw new Error('В файле нет блоков с ценами проектов')
  const groups = new Map<string, Quote[]>()
  for (const quote of quotes) {
    const key = priceNameKey(quote.sourceName)
    groups.set(key, [...(groups.get(key) || []), quote])
  }
  const choices: MarketingChoice[] = []
  const rows: MarketingPriceRow[] = []
  for (const [key, variants] of groups) {
    const winner = [...variants].sort((left, right) => score(right) - score(left) || variants.indexOf(right) - variants.indexOf(left))[0]
    const projectName = priceProjectName(key)
    choices.push({ projectName, sourceName: winner.sourceName, skipped: variants.filter(item => item !== winner).map(item => item.sourceName) })
    for (const [configuration, price] of Object.entries(winner.cashless) as [ConfigurationKey, number][]) {
      rows.push({ projectName, configuration, region: kind.cashless, price, ...(isDealerKind(kind.cashless) ? { dealerOptions: winner.dealerOptions } : {}) })
    }
    for (const [configuration, price] of Object.entries(winner.cash) as [ConfigurationKey, number][]) {
      rows.push({ projectName, configuration, region: kind.cash, price })
    }
  }
  choices.sort((left, right) => left.projectName.localeCompare(right.projectName, 'ru'))
  return { choices, rows }
}

export function parseMarketingGrid(grid: unknown[][], filename: string, sheetName?: string) {
  const kind = marketingFileKind(filename)
  const where = (index: number) => sheetName ? `Лист «${sheetName}», строка ${index + 1}` : `Строка ${index + 1}`
  const quotes: Quote[] = []
  for (let index = 0; index < grid.length; index++) {
    const columns = kitColumns(grid[index], kind)
    if (!columns.size) continue
    const payCol = paymentColumn(grid[index])
    // Новый формат: название проекта и комплектации в одной строке, рядом колонка «Оплата».
    if (payCol >= 0) {
      const sourceName = text(grid[index]?.[0])
      if (!sourceName || kitOf(sourceName, kind) || labelOf(sourceName) === 'оплата') throw new Error(`${where(index)}: нет названия проекта`)
      validateKits(sourceName, columns, kind, grid[index], where(index))
      const quote: Quote = { sourceName, cashless: {}, cash: {}, dealerOptions: [] }
      for (let row = index + 1; row < grid.length && !kitColumns(grid[row], kind).size; row++) {
        const name = text(grid[row]?.[0])
        const label = labelOf(name)
        if (!name) continue
        if (label === 'название проекта') break
        const targetKey = paymentTarget(grid[row]?.[payCol]) ?? priceRowTarget(name, where(row))
        const target = targetKey === 'cashless' ? quote.cashless : targetKey === 'cash' ? quote.cash : null
        if (!target && !(isDealerKind(kind.cashless) && name)) continue
        for (const [column, kit] of columns) {
          const price = money(grid[row]?.[column])
          if (!price) continue
          if (target) target[kit] = price
          else if (isDealerKind(kind.cashless)) quote.dealerOptions.push({ name, price, kind: label.startsWith('сборка') ? 'assembly' : 'extra' })
        }
      }
      if (!Object.keys(quote.cashless).length) throw new Error(`${sourceName}: нет стоимости дома`)
      quotes.push(quote)
      continue
    }
    // Прежний формат: строка комплектаций, название проекта в тех же колонках выше.
    if (index === 0) continue
    const sourceName = [...columns.keys()].map(column => text(grid[index - 1]?.[column])).find(value => value && !kitOf(value, kind))
    if (!sourceName) throw new Error(`${where(index)}: нет названия проекта`)
    validateKits(sourceName, columns, kind, grid[index], where(index))
    const quote: Quote = { sourceName, cashless: {}, cash: {}, dealerOptions: [] }
    for (let row = index + 1; row < grid.length && !kitColumns(grid[row], kind).size; row++) {
      const name = text(grid[row]?.[0])
      const label = labelOf(name)
      if (label === 'название проекта') break
      const targetKey = priceRowTarget(name, where(row))
      const target = targetKey === 'cashless' ? quote.cashless : targetKey === 'cash' ? quote.cash : null
      for (const [column, kit] of columns) {
        const price = money(grid[row]?.[column])
        if (!price) continue
        if (target) target[kit] = price
        else if (isDealerKind(kind.cashless) && name) quote.dealerOptions.push({ name, price, kind: label.startsWith('сборка') ? 'assembly' : 'extra' })
      }
    }
    if (!Object.keys(quote.cashless).length) throw new Error(`${sourceName}: нет стоимости дома`)
    quotes.push(quote)
  }
  return finishQuotes(quotes, kind)
}

export type MarketingIssue = { projectName: string; kind: 'technology' | 'duplicate'; detail: string }
export type CatalogPriceProject = { id: string; name: string; slug: string | null; technology: CatalogTechnology }

// Чужая технология или два проекта с одним названием не отменяют цены остальных домов из файла.
// Slug черновику не нужен: цена хранится на номере карточки.
export function matchMarketingCatalog(parsed: { choices: MarketingChoice[]; rows: MarketingPriceRow[] }, projects: CatalogPriceProject[], technology: CatalogTechnology) {
  const issues: MarketingIssue[] = []
  const blocked = new Set<string>()
  const byKey = new Map<string, { id: string; slug: string; name: string }>()
  const grouped = new Map<string, CatalogPriceProject[]>()
  for (const project of projects) {
    const key = priceNameKey(project.name)
    if (!parsed.choices.some(item => priceNameKey(item.projectName) === key)) continue
    grouped.set(key, [...(grouped.get(key) || []), project])
  }
  for (const choice of parsed.choices) {
    const key = priceNameKey(choice.projectName)
    const found = grouped.get(key) || []
    const same = found.filter(project => project.technology === technology)
    if (!found.length) continue
    if (!same.length) {
      issues.push({ projectName: choice.projectName, kind: 'technology', detail: `«${choice.projectName}» совпало с проектом «${found[0].name}» другой технологии` })
      blocked.add(key)
      continue
    }
    if (same.length > 1) {
      issues.push({ projectName: choice.projectName, kind: 'duplicate', detail: `Два проекта называются «${same[0].name}», цены не записаны` })
      blocked.add(key)
      continue
    }
    byKey.set(key, { id: same[0].id, slug: same[0].slug?.trim() || '', name: same[0].name })
  }
  const unmatched = parsed.choices.filter(choice => {
    const key = priceNameKey(choice.projectName)
    return !byKey.has(key) && !blocked.has(key)
  }).map(choice => choice.projectName)
  const rows = parsed.rows.flatMap(row => {
    const project = byKey.get(priceNameKey(row.projectName))
    return project ? [{ projectId: project.id, projectSlug: project.slug, label: project.name, configuration: row.configuration, region: row.region, price: row.price, ...(row.dealerOptions !== undefined ? { dealerOptions: row.dealerOptions } : {}) }] : []
  })
  return { rows, unmatched, issues }
}
