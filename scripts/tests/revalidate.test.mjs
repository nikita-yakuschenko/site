import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

const calls = []
mock.module('next/cache', {
  namedExports: { revalidateTag: (tag, profile) => { calls.push({ tag, profile }) } },
})
const { GET, POST } = await import('../../src/app/api/revalidate/route.ts')

const secret = 'site-revalidate-secret'
const env = process.env.CMS_REVALIDATE_SECRET
process.env.CMS_REVALIDATE_SECRET = secret
test.after(() => {
  if (env === undefined) delete process.env.CMS_REVALIDATE_SECRET
  else process.env.CMS_REVALIDATE_SECRET = env
})

function post(body, authorization = `Bearer ${secret}`) {
  const headers = { 'Content-Type': 'application/json' }
  if (authorization) headers.Authorization = authorization
  return new Request('http://localhost/api/revalidate', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })
}

test.beforeEach(() => { calls.length = 0 })

test('missing, wrong or unconfigured secret is 401 and revalidates nothing', async () => {
  for (const authorization of [null, 'Bearer wrong', secret, `Bearer ${secret} extra`]) {
    const response = await POST(post({ tags: ['blocks'] }, authorization))
    assert.equal(response.status, 401)
  }
  delete process.env.CMS_REVALIDATE_SECRET
  try {
    assert.equal((await POST(post({ tags: ['blocks'] }))).status, 401)
  } finally {
    process.env.CMS_REVALIDATE_SECRET = secret
  }
  assert.equal(calls.length, 0)
})

test('unknown tags are dropped and content tags revalidate in the background', async () => {
  const response = await POST(post({ tags: ['blocks', 'unknown', 'projects', 'prices'] }))
  assert.equal(response.status, 202)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { revalidated: ['blocks', 'projects', 'prices'] })
  assert.deepEqual(calls, [
    { tag: 'blocks', profile: 'max' },
    { tag: 'projects', profile: 'max' },
    { tag: 'prices', profile: 'max' },
  ])
})

test('a page change revalidates the pages tag in the background', async () => {
  const response = await POST(post({ tags: ['pages'] }))
  assert.equal(response.status, 202)
  assert.deepEqual(calls, [{ tag: 'pages', profile: 'max' }])
})

test('a mixed list gives settings an immediate profile and content a background one', async () => {
  const response = await POST(post({ tags: ['settings', 'blocks'] }))
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { revalidated: ['settings', 'blocks'] })
  assert.deepEqual(calls, [
    { tag: 'settings', profile: { expire: 0 } },
    { tag: 'blocks', profile: 'max' },
  ])
})

test('a settings change expires the settings tag that messengers, Roistat and Metrica read with', async () => {
  const response = await POST(post({ tags: ['settings'] }))
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { revalidated: ['settings'] })
  assert.deepEqual(calls, [{ tag: 'settings', profile: { expire: 0 } }])
})

test('empty after filtering, malformed bodies and too many tags are 400', async () => {
  const bodies = [
    { tags: ['unknown'] },
    { tags: [] },
    { tags: 'blocks' },
    {},
    { tags: ['blocks', 42] },
    { tags: Array.from({ length: 31 }, () => 'blocks') },
    'not json',
  ]
  for (const body of bodies) assert.equal((await POST(post(body))).status, 400)
  assert.equal(calls.length, 0)
})

test('GET is 405', async () => {
  const response = GET()
  assert.equal(response.status, 405)
  assert.equal(response.headers.get('allow'), 'POST')
  assert.equal(calls.length, 0)
})
