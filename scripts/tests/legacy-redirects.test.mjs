import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { legacyJournalRedirect } from '../../config/legacy-journal-redirects.ts'
import { legacyRedirect } from '../../config/legacy-redirects.ts'

const journal = new DatabaseSync(fileURLToPath(new URL('../../data/journal.sqlite', import.meta.url)), { readOnly: true })
const journalSlugs = () => journal.prepare('SELECT slug FROM journal_posts ORDER BY slug').all().map(row => row.slug)

const combinations = [
  ['avgst.ru', '/articles'],
  ['avgst.ru', '/tpost'],
  ['avgst.ru', '/articles/tpost'],
  ['msk.avgst.ru', '/articles'],
  ['msk.avgst.ru', '/tpost'],
  ['msk.avgst.ru', '/articles/tpost'],
]

test('каждый старый адрес статьи блога ведёт в журнал на том же хосте', () => {
  const slugs = journalSlugs()
  assert.ok(slugs.length > 300, `в журнале всего ${slugs.length} статей`)
  for (const [host, prefix] of combinations) {
    for (const slug of slugs) {
      const source = new URL(`https://${host}${prefix}/abcdefghij-${slug}`)
      const redirect = legacyJournalRedirect(source, () => slugs)
      assert.equal(redirect?.status, 301, `${host}${source.pathname}`)
      assert.equal(redirect?.url.origin, source.origin, `${host}${source.pathname}`)
      assert.equal(redirect?.url.pathname, `/journal/${slug}`, `${host}${source.pathname}`)
    }
  }
})

test('слаг без статьи в журнале отдаёт 404, а не редирект на старый сайт', () => {
  for (const [host, prefix] of combinations) {
    const source = new URL(`https://${host}${prefix}/0000000000-nesushchestvuyushchiy-slag`)
    assert.equal(legacyJournalRedirect(source, journalSlugs), null, source.href)
    assert.equal(legacyRedirect(source), null, source.href)
  }
})

test('разделы блога по-прежнему уходят на старый сайт', () => {
  for (const path of ['/articles', '/tpost', '/articles/foo', '/articles/abcdefghi-slug', '/articles/abcdefghijk-slug', '/articles/abcdefghij-slug/more']) {
    const source = new URL(`https://avgst.ru${path}`)
    assert.equal(legacyJournalRedirect(source, journalSlugs), null, path)
    const redirect = legacyRedirect(source)
    assert.equal(redirect?.status, 307, path)
    assert.equal(redirect?.url.host, 'old.avgst.ru', path)
  }
})


// Старые адреса каталога: каждая ветка должна отдавать постоянный 301 на
// существующую страницу без параметров отбора (отбор закрыт noindex).
const target = (path) => {
  const result = legacyRedirect(new URL(path, 'https://avgst.ru'))
  return result && { status: result.status, url: result.url.href }
}

test('адреса проектов с префиксом pkd- снимают префикс постоянным 301', () => {
  assert.deepEqual(target('/catalog/pkd-scandy-78'), { status: 301, url: 'https://avgst.ru/catalog/scandy-78' })
  assert.deepEqual(target('/catalog/pkd-barnhouse-138?utm_source=x'), { status: 301, url: 'https://avgst.ru/catalog/barnhouse-138?utm_source=x' })
})

test('старые разделы каталога ведут на список без фильтра и параметров отбора', () => {
  for (const path of ['/catalog/modulnye-doma', '/catalog/panelno-karkasnye-doma', '/catalog/karkasnye-doma', '/catalog/doma', '/catalog/dachi', '/catalog/dachi/page/2', '/catalog/barnkhaus']) {
    assert.deepEqual(target(path), { status: 301, url: 'https://avgst.ru/catalog' }, path)
  }
  assert.deepEqual(target('/catalog/modulnye-doma?param1=1&tfc_city=nn&utm_source=x'), { status: 301, url: 'https://avgst.ru/catalog?utm_source=x' })
})

test('товар старого раздела остаётся товаром, если он есть в каталоге', () => {
  assert.deepEqual(target('/catalog/modulnye-doma/product/barnhouse-115'), { status: 301, url: 'https://avgst.ru/catalog/barnhouse-115' })
  assert.deepEqual(target('/catalog/panelno-karkasnye-doma/product/unknown-slug'), { status: 301, url: 'https://avgst.ru/catalog' })
})

test('поисковый параметр cat с главной ведёт в каталог', () => {
  assert.deepEqual(target('/?cat=dachi'), { status: 301, url: 'https://avgst.ru/catalog' })
  assert.deepEqual(target('/?cat=doma&utm_source=x'), { status: 301, url: 'https://avgst.ru/catalog?utm_source=x' })
  assert.equal(target('/?cat=other'), null)
  assert.equal(target('/?utm_source=x'), null)
})

test('живые адреса и статьи не перехватываются', () => {
  assert.equal(target('/catalog/barnhouse-115'), null)
  assert.equal(target('/about'), null)
  assert.deepEqual(target('/articles/foo'), { status: 307, url: 'https://old.avgst.ru/articles/foo' })
})
