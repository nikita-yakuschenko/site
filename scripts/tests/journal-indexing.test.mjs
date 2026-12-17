import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

let host = 'avgst.ru'
mock.module('next/headers', { namedExports: { headers: async () => new Headers({ host }) } })
const { journalIndexable, journalIndexableForHost } = await import('../../src/app/journal/indexing.ts')

test('journal is indexable everywhere except the msk segment', () => {
  for (const value of ['avgst.ru', 'www.avgst.ru', 'localhost:3000', null]) assert.equal(journalIndexableForHost(value), true, String(value))
  for (const value of ['msk.avgst.ru', 'msk.avgst.ru:443', 'MSK.AVGST.RU']) assert.equal(journalIndexableForHost(value), false, value)
})

test('journal logo leads to the main site without a duplicate text link', async () => {
  const header = await readFile(new URL('../../src/app/journal/journal-header.tsx', import.meta.url), 'utf8')
  assert.match(header, /<Link href="\/" aria-label="Авангард Строй — на главную">/)
  assert.doesNotMatch(header, /href="\/journal"[^>]*aria-label=/)
  assert.doesNotMatch(header, /Основной сайт/)
})

test('the request helper reads the host header', async () => {
  assert.equal(await journalIndexable(), true)
  host = 'msk.avgst.ru'
  assert.equal(await journalIndexable(), false)
  host = 'avgst.ru'
})
