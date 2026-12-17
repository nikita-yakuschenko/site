import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

const voterCookie = 'avgst_journal_voter'
const voter = '123e4567-e89b-12d3-a456-426614174000'
const jar = new Map()
const posts = new Set(['pervyj', 'vtoroj'])

mock.module('next/headers', {
  namedExports: {
    cookies: async () => ({
      get: name => jar.has(name) ? { value: jar.get(name) } : undefined,
      set: (name, value) => jar.set(name, value),
    }),
  },
})
mock.module(new URL('../../src/app/journal/archive.ts', import.meta.url).href, {
  namedExports: { getJournalPost: slug => posts.has(slug) ? { slug } : undefined },
})

process.env.CMS_SITE_API_KEY = 'journal-reactions-site-key-0123456789'
process.env.CMS_PUBLIC_URL = 'https://cms.example'

const { getJournalReactions, getJournalReactionTotals, recordJournalReaction } = await import('../../src/app/journal/reactions.ts')

const originalFetch = globalThis.fetch

function json(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

function cms(t, handler) {
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init: init ?? {} })
    return handler(String(url), init ?? {}, calls.length)
  }
  t.after(() => { globalThis.fetch = originalFetch })
  return calls
}

function noCalls(t) {
  const calls = cms(t, () => { throw new Error('CMS не должен вызываться') })
  return calls
}

test('карточки журнала читают счётчики набора статей из CMS', async t => {
  const calls = cms(t, () => json({ items: { pervyj: { likes: 3, shares: 1 }, vtoroj: { likes: 0, shares: 2 } } }))
  assert.deepEqual({ ...await getJournalReactionTotals(['pervyj', 'vtoroj']) }, {
    pervyj: { likes: 3, shares: 1 },
    vtoroj: { likes: 0, shares: 2 },
  })
  assert.equal(calls.length, 1)
  assert.equal(new URL(calls[0].url).origin, 'https://cms.example')
  assert.equal(new URL(calls[0].url).pathname, '/api/journal-reactions/reactions')
  assert.equal(new URL(calls[0].url).searchParams.get('slugs'), 'pervyj,vtoroj')
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${process.env.CMS_SITE_API_KEY}`)
  assert.equal(calls[0].init.cache, 'no-store')
})

test('страница статьи читает счётчики одной статьи и узнаёт свой лайк по куке', async t => {
  jar.set(voterCookie, voter)
  const calls = cms(t, () => json({ likes: 4, shares: 2, liked: true }))
  assert.deepEqual(await getJournalReactions('pervyj'), { likes: 4, shares: 2, liked: true })
  const query = new URL(calls[0].url).searchParams
  assert.equal(query.get('slug'), 'pervyj')
  assert.equal(query.get('key'), `v:${voter}`)
})

test('лайк и шер пишут в CMS, а лайк заводит случайную куку визитёра', async t => {
  jar.clear()
  const calls = cms(t, () => json({ likes: 1, shares: 0, liked: true }))
  assert.deepEqual(await recordJournalReaction('pervyj', 'like'), { likes: 1, shares: 0, liked: true })
  const body = JSON.parse(calls[0].init.body)
  assert.deepEqual(Object.keys(body).sort(), ['action', 'key', 'slug'])
  assert.equal(body.action, 'like')
  assert.equal(body.slug, 'pervyj')
  assert.match(body.key, /^v:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  assert.equal(jar.get(voterCookie), body.key.slice(2), 'кука — тот же случайный идентификатор, что ушёл в CMS')
})

test('шер без куки не выдумывает визитёра', async t => {
  jar.clear()
  const calls = cms(t, () => json({ likes: 0, shares: 1, liked: false }))
  assert.deepEqual(await recordJournalReaction('pervyj', 'share'), { likes: 0, shares: 1, liked: false })
  assert.deepEqual(JSON.parse(calls[0].init.body), { slug: 'pervyj', action: 'share' })
  assert.equal(jar.has(voterCookie), false)
})

test('недоступная CMS не роняет страницу и не подменяет числа', async t => {
  cms(t, () => { throw new Error('network down') })
  assert.deepEqual({ ...await getJournalReactionTotals(['pervyj']) }, {})
  assert.deepEqual(await getJournalReactions('pervyj'), { likes: 0, shares: 0, liked: false })

  cms(t, () => json({ error: 'Нет доступа' }, 401))
  assert.deepEqual({ ...await getJournalReactionTotals(['pervyj']) }, {})
  assert.deepEqual(await getJournalReactions('pervyj'), { likes: 0, shares: 0, liked: false })
  assert.equal(await recordJournalReaction('pervyj', 'like'), null)
})

test('неизвестная статья и мусор во вводе не ходят в CMS', async t => {
  noCalls(t)
  assert.deepEqual(await getJournalReactions('net-takoj'), { likes: 0, shares: 0, liked: false })
  assert.equal(await recordJournalReaction('net-takoj', 'like'), null)
  assert.equal(await recordJournalReaction('pervyj', 'clap'), null)
  assert.deepEqual({ ...await getJournalReactionTotals([]) }, {})
})
