import test from 'node:test'
import assert from 'node:assert/strict'
import { journalReactionsReadEndpoint, journalReactionsWriteEndpoint } from '../src/collections/journal-reactions-endpoint'

const apiKey = 'journal-reactions-test-key-0123456789abcdef'
const voterA = 'v:123e4567-e89b-12d3-a456-426614174000'
const voterB = 'v:223e4567-e89b-12d3-a456-426614174000'

type Stored = { slug: string; shares: number; voters: string[] }

// Drizzle binding: строки шаблона лежат в чанках с массивом value, подстановки — отдельными значениями.
function statement(query: unknown) {
  const params: unknown[] = []
  const text = ((query as { queryChunks?: unknown[] }).queryChunks ?? []).map(chunk => {
    if (typeof chunk === 'string' || typeof chunk === 'number' || typeof chunk === 'boolean') {
      params.push(chunk)
      return `$${params.length}`
    }
    const value = (chunk as { value?: unknown })?.value
    if (Array.isArray(value)) return value.join('')
    if (value === undefined) throw new Error('Неожиданный чанк SQL')
    params.push(value)
    return `$${params.length}`
  }).join('').replace(/\s+/g, ' ').trim()
  return { text, params }
}

function view(row: Stored) {
  return { slug: row.slug, shares: String(row.shares), voters: [...row.voters] }
}

// Имитация Postgres: те же условия, что в SQL, чтобы проверить контракт эндпоинта без живой базы.
function fakeStore() {
  const rows = new Map<string, Stored>()
  const execute = async (query: unknown) => {
    const { text, params } = statement(query)
    if (text.startsWith('INSERT INTO "journal_reactions"') && text.includes('"shares" = COALESCE')) {
      const slug = String(params[0])
      const row = rows.get(slug) ?? { slug, shares: 0, voters: [] }
      row.shares += 1
      rows.set(slug, row)
      return { rows: [view(row)] }
    }
    if (text.startsWith('INSERT INTO "journal_reactions"')) {
      assert.match(text, /WHERE NOT \(COALESCE\("journal_reactions"\."voters", '\[\]'::jsonb\) @> \$\d+::jsonb\)/, 'лайк обязан не срабатывать повторно')
      const slug = String(params[0])
      const marks = JSON.parse(String(params[1])) as string[]
      const row = rows.get(slug) ?? { slug, shares: 0, voters: [] }
      if (marks.every(mark => row.voters.includes(mark))) return { rows: [] }
      for (const mark of marks) if (!row.voters.includes(mark)) row.voters.push(mark)
      rows.set(slug, row)
      return { rows: [view(row)] }
    }
    if (text.startsWith('UPDATE "journal_reactions"')) {
      assert.match(text, /AND COALESCE\("voters", '\[\]'::jsonb\) @> \$\d+::jsonb/, 'анлайк обязан срабатывать только для проголосовавшего')
      const [mark, slug] = [String(params[0]), String(params[1])]
      const row = rows.get(slug)
      if (!row || !row.voters.includes(mark)) return { rows: [] }
      row.voters = row.voters.filter(item => item !== mark)
      return { rows: [view(row)] }
    }
    throw new Error(`Неизвестный запрос: ${text}`)
  }
  return { rows, execute }
}

function request(store: ReturnType<typeof fakeStore>, options: { url: string; key?: string; body?: unknown }) {
  const payload = {
    find: async ({ where }: { where?: { slug?: { in?: unknown[] } } }) => ({
      docs: (where?.slug?.in ?? []).map(String).flatMap(slug => store.rows.has(slug) ? [view(store.rows.get(slug)!)] : []),
    }),
    db: { drizzle: { execute: store.execute } },
  }
  return {
    url: `http://cms.test${options.url}`,
    headers: new Headers(options.key === undefined ? {} : { authorization: `Bearer ${options.key}` }),
    json: async () => options.body,
    payload,
  }
}

async function call(handler: typeof journalReactionsReadEndpoint, store: ReturnType<typeof fakeStore>, url: string, options: { key?: string; body?: unknown } = {}) {
  const response = await handler.handler!(request(store, { url, ...options }) as never)
  return { response, body: await response.json() as Record<string, unknown> }
}

async function withSiteKey(run: () => Promise<void>) {
  const previous = process.env.CMS_SITE_API_KEY
  process.env.CMS_SITE_API_KEY = apiKey
  try { await run() } finally {
    if (previous === undefined) delete process.env.CMS_SITE_API_KEY
    else process.env.CMS_SITE_API_KEY = previous
  }
}

test('journal reactions live in CMS: like is idempotent per visitor, unlike decreases, share increases', async () => {
  await withSiteKey(async () => {
    const store = fakeStore()
    const react = (action: string, key = voterA) => call(journalReactionsWriteEndpoint, store, '/api/journal-reactions/reactions', { key: apiKey, body: { slug: 'karkasnyj-dom', action, key } })

    assert.deepEqual((await react('like')).body, { likes: 1, shares: 0, liked: true })
    assert.deepEqual((await react('like')).body, { likes: 1, shares: 0, liked: true }, 'повторный лайк тем же визитёром не увеличивает число')
    assert.deepEqual((await react('like', voterB)).body, { likes: 2, shares: 0, liked: true })
    assert.deepEqual((await react('unlike')).body, { likes: 1, shares: 0, liked: false })
    assert.deepEqual((await react('unlike')).body, { likes: 1, shares: 0, liked: false }, 'повторный анлайк не уводит число ниже нуля')
    assert.deepEqual((await react('share')).body, { likes: 1, shares: 1, liked: false })
    assert.deepEqual((await react('share', voterB)).body, { likes: 1, shares: 2, liked: true })
  })
})

test('journal reactions are read for one article and for a set of related slugs', async () => {
  await withSiteKey(async () => {
    const store = fakeStore()
    await call(journalReactionsWriteEndpoint, store, '/api/journal-reactions/reactions', { key: apiKey, body: { slug: 'pervyj', action: 'like', key: voterA } })
    await call(journalReactionsWriteEndpoint, store, '/api/journal-reactions/reactions', { key: apiKey, body: { slug: 'pervyj', action: 'share', key: voterA } })

    const single = await call(journalReactionsReadEndpoint, store, `/api/journal-reactions/reactions?slug=pervyj&key=${voterA}`, { key: apiKey })
    assert.equal(single.response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(single.body, { likes: 1, shares: 1, liked: true })

    const many = await call(journalReactionsReadEndpoint, store, '/api/journal-reactions/reactions?slugs=pervyj,vtoroj', { key: apiKey })
    assert.deepEqual(many.body, { items: { pervyj: { likes: 1, shares: 1, liked: false }, vtoroj: { likes: 0, shares: 0, liked: false } } })

    const missing = await call(journalReactionsReadEndpoint, store, '/api/journal-reactions/reactions?slug=net-takoj', { key: apiKey })
    assert.deepEqual(missing.body, { likes: 0, shares: 0, liked: false })
  })
})

test('journal reactions refuse a foreign key, bad input and an unknown action', async () => {
  await withSiteKey(async () => {
    const store = fakeStore()
    const foreign = await call(journalReactionsReadEndpoint, store, '/api/journal-reactions/reactions?slug=pervyj', { key: 'foreign-key-0123456789abcdef0123456789' })
    assert.equal(foreign.response.status, 401)

    const foreignWrite = await call(journalReactionsWriteEndpoint, store, '/api/journal-reactions/reactions', { key: 'foreign-key-0123456789abcdef0123456789', body: { slug: 'pervyj', action: 'like', key: voterA } })
    assert.equal(foreignWrite.response.status, 401)

    const noAuth = await call(journalReactionsReadEndpoint, store, '/api/journal-reactions/reactions?slug=pervyj')
    assert.equal(noAuth.response.status, 401)

    for (const body of [{ slug: 'pervyj', action: 'clap', key: voterA }, { slug: 'pervyj', action: 'like' }, { slug: 'Pervyj!', action: 'like', key: voterA }]) {
      const response = await call(journalReactionsWriteEndpoint, store, '/api/journal-reactions/reactions', { key: apiKey, body })
      assert.equal(response.response.status, 400, JSON.stringify(body))
    }
    const badRead = await call(journalReactionsReadEndpoint, store, '/api/journal-reactions/reactions?slug=Pervyj!', { key: apiKey })
    assert.equal(badRead.response.status, 400)
  })
})
