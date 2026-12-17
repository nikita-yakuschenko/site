import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { legacyJournalRedirect, legacyJournalSlugs } from '../../config/legacy-journal-redirects.ts'
import { legacyRedirect } from '../../config/legacy-redirects.ts'

const journal = new DatabaseSync(fileURLToPath(new URL('../../data/journal.sqlite', import.meta.url)), { readOnly: true })

test('every migrated old blog article redirects to a journal page that exists', () => {
  // 46 articles with traffic in the 90-day Metrika export.
  assert.equal(legacyJournalSlugs.size, 46)
  for (const slug of legacyJournalSlugs) {
    const source = new URL(`https://avgst.ru/articles/tpost/abcdefghij-${slug}`)
    const redirect = legacyJournalRedirect(source)
    assert.equal(redirect?.status, 301, slug)
    assert.equal(redirect?.url.origin, source.origin, slug)
    assert.equal(redirect?.url.pathname, `/journal/${slug}`, slug)
    const post = journal.prepare('SELECT title, body_html, body_text, published_at FROM journal_posts WHERE slug = ?').get(slug)
    assert.ok(post, `${slug} отсутствует в архиве журнала`)
    assert.ok(post.title && post.body_html.trim() && post.body_text.trim(), `${slug}: пустая статья`)
    assert.ok(!Number.isNaN(Date.parse(post.published_at)), `${slug}: нет даты публикации`)
  }
})

test('old blog addresses outside the migration still fall back to the old site', () => {
  const source = new URL('https://avgst.ru/articles/tpost/kngoc923z1-vistavka-domov-v-kottedzhnom-posyolke-av')
  assert.equal(legacyJournalRedirect(source), null)
  const redirect = legacyRedirect(source)
  assert.equal(redirect?.status, 307)
  assert.equal(redirect?.url.host, 'old.avgst.ru')
  assert.equal(redirect?.url.pathname, '/articles/tpost/kngoc923z1-vistavka-domov-v-kottedzhnom-posyolke-av')
})

test('article sections and other tpost pages keep the old-site redirect', () => {
  for (const path of ['/articles', '/tpost', '/tpost/xz316yalg1-skolko-vremeni-stroitsya-karkasnii-dom']) {
    const source = new URL(`https://avgst.ru${path}`)
    assert.equal(legacyJournalRedirect(source), null, path)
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
