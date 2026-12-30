import test from 'node:test'
import assert from 'node:assert/strict'
import { configurationKeys, priceConfigurationKeys } from '../../src/lib/catalog/configuration-rules'
import { summaryConfiguration } from '../src/config/price-kinds'
import { marketingFileKind, matchMarketingCatalog, parseMarketingGrid, priceNameKey } from '../src/config/marketing-prices'
import { mergePriceRows, parsePriceRows, type PriceInput } from '../src/config/price-import'

const kits = [null, null, null, null, null, 'Старт', 'Базовая', 'Проектная', 'Под ключ']

test('a modular house keeps the layout with the higher package total', () => {
  const parsed = parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'Барн 46 (1К)', 'Барн 46 (1К)', 'Барн 46 (1К)', 'Барн 46 (1К)'],
    kits,
    ['Стоимость дома', null, null, null, null, 1457000, 2227000, 2815000, 3864000],
    ['Специальное предложение', null, null, null, null, 1283000, 1960000, 2478000, 3401000],
    ['Допы'],
    ['Терраса', null, null, null, null, 388000, null, 'Включено', 'Включено'],
    ['Название проекта', null, null, null, null, 'Барн 46 (2К)', 'Барн 46 (2К)', 'Барн 46 (2К)', 'Барн 46 (2К)'],
    kits,
    ['Стоимость дома', null, null, null, null, 1469000, 2209000, 2808000, 3897000],
    ['Специальное предложение', null, null, null, null, 1293000, 1944000, 2472000, 3430000],
  ], '41. НН. МД. Маркетинг.Октябрь 2026.xlsx')
  assert.deepEqual(parsed.choices, [{ projectName: 'Барнхаус 46', sourceName: 'Барн 46 (2К)', skipped: ['Барн 46 (1К)'] }])
  assert.equal(parsed.rows.find(row => row.configuration === 'low' && row.region === 'cashless-nn')?.price, 2209000)
  assert.equal(parsed.rows.find(row => row.configuration === 'kit' && row.region === 'cash-nn')?.price, 1293000)
  assert.equal(parsed.rows.some(row => row.price === 388000), false)
})

test('moscow panel file maps the base kit to the standard price', () => {
  const parsed = parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'Барнхаус 115 (1 с/у)', 'Барнхаус 115 (1 с/у)', 'Барнхаус 115 (1 с/у)'],
    [null, null, null, null, null, 'Старт', 'Базовая', 'Проектная'],
    ['Стоимость дома', null, null, null, null, 1000000, 2000000, 3000000],
    ['Специальное предложение', null, null, null, null, 900000, 1800000, 2700000],
    ['Название проекта', null, null, null, null, 'Барнхаус 115 (2 с/у)', 'Барнхаус 115 (2 с/у)', 'Барнхаус 115 (2 с/у)'],
    [null, null, null, null, null, 'Старт', 'Базовая', 'Проектная'],
    ['Стоимость дома', null, null, null, null, 1100000, 2100000, 3100000],
    ['Специальное предложение', null, null, null, null, 990000, 1900000, 2800000],
  ], '32. МСК. Маркетинг. Октябрь. ПКД с производства.xlsx')
  assert.equal(parsed.choices[0].sourceName, 'Барнхаус 115 (2 с/у)')
  assert.deepEqual(parsed.rows.map(row => [row.configuration, row.region, row.price]), [
    ['low', 'cashless-msk', 1100000],
    ['middle', 'cashless-msk', 2100000],
    ['high', 'cashless-msk', 3100000],
    ['low', 'cash-msk', 990000],
    ['middle', 'cash-msk', 1900000],
    ['high', 'cash-msk', 2800000],
  ])
})

test('a dealer file keeps the start price and the dealer special', () => {
  const parsed = parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'А-фрейм 52', null, 'Навигация по домам'],
    [null, null, null, null, null, 'Старт', null, 'Дом'],
    ['Стоимость дома', null, null, null, null, 745000],
    ['Специальное предложение', null, null, null, null, 656000],
    ['Сборка Нижний Новгород', null, null, null, null, 80000],
  ], '16. Дилер. ПКД. Маркетинг. Октябрь 2026.xlsx')
  assert.deepEqual(parsed.rows, [
    { projectName: 'А-фрейм 52', configuration: 'kit', region: 'cashless-dealer', price: 745000, dealerOptions: [{ name: 'Сборка Нижний Новгород', price: 80000, kind: 'assembly' }] },
    { projectName: 'А-фрейм 52', configuration: 'kit', region: 'cash-dealer', price: 656000 },
  ])
  assert.equal(marketingFileKind('16. Дилер. МД. Маркетинг. Октябрь 2026.xlsx').modular, true)
  assert.equal(priceNameKey('Барн 90 (23,8)'), 'барнхаус 90')
})

test('dealer options survive the import from the selected layout only', () => {
  const parsed = parseMarketingGrid([
    ['Название проекта', 'Барн 46 (1К)'],
    [null, 'Старт'],
    ['Стоимость дома', 904000],
    ['Допы'],
    ['Окна', 337000],
    ['Терраса', 294000],
    ['Название проекта', 'Барн 46 (2К)'],
    [null, 'Старт'],
    ['Стоимость дома', 915000],
    ['Допы'],
    ['Окна', 304000],
    ['Электрика', '—'],
  ], '17.1 Дилер. МД. Маркетинг.xlsx')
  const matched = matchMarketingCatalog(parsed, [{ id: '1', name: 'Барнхаус 46', slug: 'barn-46', technology: 'modular' }], 'modular')
  assert.equal(parsed.choices[0].sourceName, 'Барн 46 (2К)')
  const [row] = parsePriceRows(matched.rows)
  assert.equal(row.price, 915000)
  assert.deepEqual(row.dealerOptions, [{ name: 'Окна', price: 304000, kind: 'extra' }])
  assert.throws(() => parsePriceRows([{ ...row, region: 'cashless-nn' }]), /дилерской цены/)
})

test('a modular cash row «Стоимость дома за наличный расчёт» is read as the cash price', () => {
  const parsed = parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'Барн 46 (2К)', 'Барн 46 (2К)', 'Барн 46 (2К)', 'Барн 46 (2К)'],
    kits,
    ['Стоимость дома', null, null, null, null, 2195000, 2900000, 3455000, 4469000],
    ['Стоимость дома за наличный расчёт', null, null, null, null, 1975500, 2610000, 3109500, 4022100],
  ], '34. МСК. МД. Маркетинг. Ноябрь 2026.xlsx', 'Маркетинг МСК МД 34')
  const price = (configuration: string, region: string) => parsed.rows.find(row => row.configuration === configuration && row.region === region)?.price
  assert.equal(price('low', 'cashless-msk'), 2900000)
  assert.equal(price('kit', 'cash-msk'), 1975500)
  assert.equal(price('low', 'cash-msk'), 2610000)
  assert.equal(price('middle', 'cash-msk'), 3109500)
  assert.equal(price('high', 'cash-msk'), 4022100)
})

test('an unknown «стоимость дома» row stops the import with sheet and row', () => {
  assert.throws(() => parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'Барн 46', 'Барн 46', 'Барн 46', 'Барн 46'],
    kits,
    ['Стоимость дома', null, null, null, null, 1000000, 2000000, 3000000, 4000000],
    ['Стоимость дома за наличные', null, null, null, null, 900000, 1800000, 2700000, 3600000],
  ], '34. МСК. МД. Маркетинг. Ноябрь 2026.xlsx', 'Маркетинг МСК МД 34'), /Лист «Маркетинг МСК МД 34», строка 4: неизвестная строка цены «Стоимость дома за наличные»/)
})

test('kits are matched by name, not by column order', () => {
  const parsed = parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'Барн 71', 'Барн 71', 'Барн 71'],
    [null, null, null, null, null, 'Под ключ', 'Стандартная', 'Проектная'],
    ['Стоимость дома', null, null, null, null, 5000000, 3000000, 4000000],
  ], '34. МСК. МД. Маркетинг. Ноябрь 2026.xlsx')
  const price = (configuration: string) => parsed.rows.find(row => row.configuration === configuration && row.region === 'cashless-msk')?.price
  assert.equal(price('low'), 3000000)
  assert.equal(price('middle'), 4000000)
  assert.equal(price('high'), 5000000)
})

test('an unknown column between the known kits is skipped', () => {
  const parsed = parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'Барн 46', 'Барн 46', 'Барн 46', 'Барн 46'],
    [null, null, null, null, null, 'Стандартная', 'Комфорт', 'Проектная', 'Под ключ'],
    ['Стоимость дома', null, null, null, null, 1000000, 1500000, 2000000, 3000000],
  ], '34. МСК. МД. Маркетинг. Ноябрь 2026.xlsx', 'Маркетинг МСК МД 34')
  const price = (configuration: string) => parsed.rows.find(row => row.configuration === configuration && row.region === 'cashless-msk')?.price
  assert.equal(price('low'), 1000000)
  assert.equal(price('middle'), 2000000)
  assert.equal(price('high'), 3000000)
  assert.equal(parsed.rows.some(row => row.price === 1500000), false)
})

test('a missing mandatory kit is an explicit error', () => {
  assert.throws(() => parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'Барн 46', 'Барн 46', 'Барн 46'],
    [null, null, null, null, null, 'Стандартная', 'Проектная', 'Старт'],
    ['Стоимость дома', null, null, null, null, 1000000, 2000000, 500000],
  ], '34. МСК. МД. Маркетинг. Ноябрь 2026.xlsx', 'Маркетинг МСК МД 34'), /Лист «Маркетинг МСК МД 34», строка 2: «Барн 46»: не найдена обязательная комплектация «Под ключ»/)
})

test('the file name decides the region and an unclear name is refused', () => {
  assert.equal(marketingFileKind('44. Нн. МД. Маркетинг. Ноябрь 2026.xlsx').cash, 'cash-nn')
  assert.equal(marketingFileKind('44. Нн. МД. Маркетинг. Ноябрь 2026.xlsx').cashless, 'cashless-nn')
  assert.equal(marketingFileKind('34. мск. МД. Маркетинг. Ноябрь 2026.xlsx').cash, 'cash-msk')
  assert.equal(marketingFileKind('4.1. Цены Маркетинг Декабрь мск КД (Каркасные дома).xlsx').cash, 'cash-msk')
  assert.throws(() => marketingFileKind('34. Маркетинг. МД. Ноябрь 2026.xlsx'), /НН или МСК/)
  assert.throws(() => marketingFileKind('34. МСК-НН. МД. Маркетинг. Ноябрь 2026.xlsx'), /НН или МСК/)
})

test('later price file replaces the same project price', () => {
  const first: PriceInput[] = [{ projectSlug: 'barn-46', configuration: 'middle', region: 'cashless-nn', price: 100 }]
  const second: PriceInput[] = [{ projectSlug: 'barn-46', configuration: 'middle', region: 'cashless-nn', price: 200 }, { projectSlug: 'barn-46', configuration: 'middle', region: 'cashless-msk', price: 300 }]
  assert.deepEqual(mergePriceRows([first, second]), [second[0], second[1]])
})

test('a draft without a slug still receives its prices', () => {
  const parsed = parseMarketingGrid([
    ['Название проекта', null, null, null, null, 'Экохаус 132', 'Экохаус 132', 'Экохаус 132'],
    [null, null, null, null, null, 'Старт', 'Базовая', 'Проектная'],
    ['Стоимость дома', null, null, null, null, 1000000, 2000000, 3000000],
    ['Название проекта', null, null, null, null, 'Барнхаус 115', 'Барнхаус 115', 'Барнхаус 115'],
    [null, null, null, null, null, 'Старт', 'Базовая', 'Проектная'],
    ['Стоимость дома', null, null, null, null, 1100000, 2100000, 3100000],
    ['Название проекта', null, null, null, null, 'Норвегия 90', 'Норвегия 90', 'Норвегия 90'],
    [null, null, null, null, null, 'Старт', 'Базовая', 'Проектная'],
    ['Стоимость дома', null, null, null, null, 1200000, 2200000, 3200000],
  ], '41. НН. ПКД. Маркетинг. Октябрь 2026.xlsx')
  const matched = matchMarketingCatalog(parsed, [
    { id: '10', name: 'Экохаус 132', slug: '', technology: 'panel' },
    { id: '11', name: 'Барнхаус 115', slug: 'barnhouse-115', technology: 'panel' },
    { id: '12', name: 'Барнхаус 115', slug: 'barnhouse-115-copy', technology: 'modular' },
  ], 'panel')
  assert.deepEqual([...new Set(matched.rows.map(row => row.projectId))], ['10', '11'])
  assert.equal(matched.rows.find(row => row.projectId === '10')?.projectSlug, '')
  assert.equal(matched.issues.length, 0)
  assert.deepEqual(matched.unmatched, ['Норвегия 90'])
})

test('the price summary reads dealer prices from the only dealer kit', () => {
  assert.equal(summaryConfiguration('cashless-dealer'), 'kit')
  assert.equal(summaryConfiguration('cash-dealer'), 'kit')
  assert.equal(summaryConfiguration('cashless-nn'), 'middle')
  assert.equal(summaryConfiguration('cashless-msk'), 'middle')
  assert.equal(summaryConfiguration('cashless-nn', true), 'low')
  assert.equal(summaryConfiguration('cash-msk', true), 'low')
})

test('modular start stays in the price list and off the public kits', () => {
  assert.deepEqual(configurationKeys(true), ['low', 'middle', 'high'])
  assert.deepEqual(priceConfigurationKeys(true), ['kit', 'low', 'middle', 'high'])
  assert.equal(priceConfigurationKeys(false).includes('kit'), true)
})

test('payment-column workbook maps cashless to region price and cash to special', () => {
  const parsed = parseMarketingGrid([
    ['А-фрейм 52', 'Оплата', 'Стартовая', 'Теплый контур', 'Жилой дом', 'Терраса / навес'],
    ['Стоимость дома', 'Б/Н', 875000, 1555000, 1808000, 182000],
    ['Стоимость дома', 'Наличный', 788000, 1399000, 1628000],
    [],
    ['А-фрейм 54', 'Оплата', 'Стартовая', 'Теплый контур', 'Жилой дом', 'Терраса / навес'],
    ['Стоимость дома', 'Б/Н', 972000, 1662000, 1927000, 214000],
    ['Стоимость дома', 'Наличный', 875000, 1496000, 1735000],
  ], '4. Цены Маркетинг Декабрь НН КД (Каркасные дома).xlsx')
  assert.deepEqual(marketingFileKind('4. Цены Маркетинг Декабрь НН КД (Каркасные дома).xlsx'), { technology: 'frame', modular: false, siteRegion: 'nn', cashless: 'cashless-nn', cash: 'cash-nn' })
  assert.deepEqual(parsed.choices.map(choice => choice.projectName), ['А-фрейм 52', 'А-фрейм 54'])
  assert.deepEqual(parsed.rows.map(row => [row.projectName, row.configuration, row.region, row.price]), [
    ['А-фрейм 52', 'low', 'cashless-nn', 875000],
    ['А-фрейм 52', 'middle', 'cashless-nn', 1555000],
    ['А-фрейм 52', 'high', 'cashless-nn', 1808000],
    ['А-фрейм 52', 'low', 'cash-nn', 788000],
    ['А-фрейм 52', 'middle', 'cash-nn', 1399000],
    ['А-фрейм 52', 'high', 'cash-nn', 1628000],
    ['А-фрейм 54', 'low', 'cashless-nn', 972000],
    ['А-фрейм 54', 'middle', 'cashless-nn', 1662000],
    ['А-фрейм 54', 'high', 'cashless-nn', 1927000],
    ['А-фрейм 54', 'low', 'cash-nn', 875000],
    ['А-фрейм 54', 'middle', 'cash-nn', 1496000],
    ['А-фрейм 54', 'high', 'cash-nn', 1735000],
  ])
  assert.equal(parsed.rows.some(row => row.price === 182000 || row.price === 214000), false)
})
