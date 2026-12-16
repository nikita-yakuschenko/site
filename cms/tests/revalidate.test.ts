import assert from 'node:assert/strict'
import test from 'node:test'
import { notifySiteRevalidate } from '../src/config/revalidate'

type Call = { url: string; init: RequestInit }

const realFetch = globalThis.fetch

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

// Сеть подменяется: тесты не ходят наружу.
function stubFetch(reply: () => Promise<Response>) {
  const calls: Call[] = []
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} })
    return reply()
  }) as typeof fetch
  return { calls, restore: () => { globalThis.fetch = realFetch } }
}

function stubWarn() {
  const messages: string[] = []
  const original = console.warn
  console.warn = (message: unknown) => { messages.push(String(message)) }
  return { messages, restore: () => { console.warn = original } }
}

function setEnv(url?: string, secret?: string) {
  const saved = { url: process.env.CMS_REVALIDATE_URL, secret: process.env.CMS_REVALIDATE_SECRET }
  if (url === undefined) delete process.env.CMS_REVALIDATE_URL
  else process.env.CMS_REVALIDATE_URL = url
  if (secret === undefined) delete process.env.CMS_REVALIDATE_SECRET
  else process.env.CMS_REVALIDATE_SECRET = secret
  return () => {
    if (saved.url === undefined) delete process.env.CMS_REVALIDATE_URL
    else process.env.CMS_REVALIDATE_URL = saved.url
    if (saved.secret === undefined) delete process.env.CMS_REVALIDATE_SECRET
    else process.env.CMS_REVALIDATE_SECRET = saved.secret
  }
}

// Первый тест файла: предупреждение о незаданных настройках выводится один раз за процесс.
test('без настроек сеть не вызывается, предупреждение выводится один раз', async () => {
  const env = setEnv()
  const warn = stubWarn()
  const net = stubFetch(async () => new Response(null, { status: 204 }))
  try {
    notifySiteRevalidate(['projects'])
    notifySiteRevalidate(['projects'])
    await settle()
    assert.equal(net.calls.length, 0)
    assert.equal(warn.messages.length, 1)
    assert.match(warn.messages[0], /CMS_REVALIDATE_URL/)
  } finally {
    net.restore()
    warn.restore()
    env()
  }
})

test('устаревшие теги уходят одним POST с Bearer и без дубликатов', async () => {
  const env = setEnv('https://site.example/api/revalidate', 'secret-token')
  const net = stubFetch(async () => Response.json({ ok: true }))
  try {
    notifySiteRevalidate(['projects', 'projects', 'pages'])
    await settle()
    assert.equal(net.calls.length, 1)
    const [call] = net.calls
    assert.equal(call.url, 'https://site.example/api/revalidate')
    assert.equal(call.init.method, 'POST')
    assert.equal((call.init.headers as Record<string, string>).Authorization, 'Bearer secret-token')
    assert.equal((call.init.headers as Record<string, string>)['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(String(call.init.body)), { tags: ['projects', 'pages'] })
  } finally {
    net.restore()
    env()
  }
})

test('ошибка сайта и обрыв сети не бросают и не раскрывают секрет', async () => {
  const env = setEnv('https://site.example/api/revalidate', 'secret-token')
  const warn = stubWarn()
  let net = stubFetch(async () => new Response('Неверный токен', { status: 401 }))
  try {
    assert.doesNotThrow(() => notifySiteRevalidate(['events']))
    await settle()
    assert.equal(warn.messages.length, 1)
    assert.match(warn.messages[0], /events/)
    assert.match(warn.messages[0], /401/)
    assert.doesNotMatch(warn.messages[0], /secret-token/)
    assert.doesNotMatch(warn.messages[0], /Неверный токен/)

    net.restore()
    net = stubFetch(async () => { throw new TypeError('fetch failed') })
    assert.doesNotThrow(() => notifySiteRevalidate(['events']))
    await settle()
    assert.equal(warn.messages.length, 2)
    assert.match(warn.messages[1], /events/)
    assert.doesNotMatch(warn.messages[1], /secret-token/)
  } finally {
    net.restore()
    warn.restore()
    env()
  }
})
