import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { appendConsentAuditEvent, consentAuditEvent } from '../../src/lib/consent-audit.ts'
import { POST as consent } from '../../src/app/api/consent/route.ts'

const hash = (address, secret) => createHmac('sha256', secret).update(address).digest('hex')

test('consent audit stores only the HMAC of the last-hop address', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'consent-audit-'))
  t.after(async () => { await rm(directory, { recursive: true, force: true }) })
  const request = new Request('https://avgst.ru/api/consent', {
    headers: { 'x-forwarded-for': '203.0.113.9, 198.51.100.7', 'user-agent': 'test-agent' },
  })
  const event = consentAuditEvent(request, {}, 'accept_all', 'test-secret')
  // Подпись считается по последнему хопу (его дописывает прокси), а не по присланному клиентом.
  assert.equal(event.ipHash, hash('198.51.100.7', 'test-secret'))
  assert.notEqual(event.ipHash, hash('203.0.113.9', 'test-secret'))
  await appendConsentAuditEvent(event, directory)
  const saved = await readFile(join(directory, 'cookie-consent-events.jsonl'), 'utf8')
  assert.ok(saved.includes('"ipHash"'))
  assert.ok(saved.includes('test-agent'))
  assert.ok(!saved.includes('198.51.100.7'))
  assert.ok(!saved.includes('203.0.113.9'))
})

test('consent audit omits the hash when there is no usable address', () => {
  const request = new Request('https://avgst.ru/api/consent', { headers: { 'x-forwarded-for': 'not-an-ip' } })
  assert.equal(consentAuditEvent(request, {}, 'necessary_only', 'test-secret').ipHash, undefined)
})

function passRateLimit(t) {
  const key = process.env.CMS_SITE_API_KEY
  const original = globalThis.fetch
  process.env.CMS_SITE_API_KEY = 'test-rate-limit-key'
  globalThis.fetch = async () => new Response('{}', { status: 200 })
  t.after(() => {
    globalThis.fetch = original
    if (key === undefined) delete process.env.CMS_SITE_API_KEY
    else process.env.CMS_SITE_API_KEY = key
  })
}

test('consent returns 413 for an oversized body and 400 for invalid JSON', async t => {
  passRateLimit(t)
  const oversized = await consent(new Request('https://avgst.ru/api/consent', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: 'x'.repeat(64 * 1024),
  }))
  assert.equal(oversized.status, 413)
  assert.deepEqual(await oversized.json(), { error: 'request-too-large' })

  const invalid = await consent(new Request('https://avgst.ru/api/consent', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"action":',
  }))
  assert.equal(invalid.status, 400)
  assert.deepEqual(await invalid.json(), { error: 'invalid-json' })
})
