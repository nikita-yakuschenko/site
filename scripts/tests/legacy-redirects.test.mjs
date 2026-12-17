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
