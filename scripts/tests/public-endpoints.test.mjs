import test from 'node:test'
import assert from 'node:assert/strict'
import { clientIP, requestIdentity } from '../../src/lib/request-limits.ts'
import { GET as health } from '../../src/app/api/health/route.ts'
import { GET as ready } from '../../src/app/api/ready/route.ts'

test('client IP is the last trusted hop, never a client-supplied first hop', () => {
  const headers = value => new Headers({ 'x-forwarded-for': value })
  assert.equal(clientIP({ headers: headers('1.1.1.1, 2.2.2.2') }), '2.2.2.2')
  assert.equal(clientIP({ headers: headers(' 1.1.1.1 , 8.8.8.8 ') }), '8.8.8.8')
  for (const value of ['', 'not-an-ip', '1.1.1.1, not-an-ip']) assert.equal(clientIP({ headers: headers(value) }), 'unknown')
  assert.equal(clientIP({ headers: new Headers() }), 'unknown')
  assert.equal(requestIdentity({ headers: headers('1.1.1.1, 2.2.2.2') }, 'k'), requestIdentity({ headers: headers('9.9.9.9, 2.2.2.2') }, 'k'))
})

test('public health exposes liveness only, without build identity', async () => {
  const response = health()
  const body = await response.json()
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(body.status, 'ok')
  assert.deepEqual(Object.keys(body).sort(), ['status', 'timestamp', 'uptimeSeconds'])
})

test('public readiness exposes status only, without build identity', async t => {
  const previous = process.env.CMS_SITE_API_KEY, warn = console.warn
  delete process.env.CMS_SITE_API_KEY
  console.warn = () => {}
  t.after(() => {
    console.warn = warn
    if (previous === undefined) delete process.env.CMS_SITE_API_KEY
    else process.env.CMS_SITE_API_KEY = previous
  })
  const response = await ready()
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { status: 'not-ready' })
})
