import test from 'node:test'
import assert from 'node:assert/strict'
import type { PayloadRequest } from 'payload'
import { metricaDealEndpoint, offlineConversionSecretEnv } from '../src/metrica/endpoint'

const logger = { warn() {}, info() {}, error() {} }
const payload = { logger } as unknown as PayloadRequest['payload']

function request(fields: Record<string, string>, headers: Record<string, string> = {}) {
  const req = new Request('https://cms.test/api/metrica/deal', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(fields),
  })
  return { url: req.url, headers: req.headers, body: req.body, payload } as unknown as PayloadRequest
}

const call = (fields: Record<string, string>, headers: Record<string, string> = {}) => metricaDealEndpoint.handler!(request(fields, headers))

test('приёмник события без секрета и без токена приложения отвечает 401', async () => {
  const previous = process.env[offlineConversionSecretEnv]
  delete process.env[offlineConversionSecretEnv]
  try {
    const response = await call({ 'data[FIELDS][ID]': '500' })
    assert.equal(response.status, 401)
    const foreign = await call({ 'data[FIELDS][ID]': '500', 'auth[domain]': 'evil.bitrix24.ru', 'auth[application_token]': 'x' })
    assert.equal(foreign.status, 401)
  } finally {
    if (previous !== undefined) process.env[offlineConversionSecretEnv] = previous
  }
})

test('приёмник события с общим секретом в заголовке принимает запрос и проверяет ID сделки', async () => {
  const previous = process.env[offlineConversionSecretEnv]
  process.env[offlineConversionSecretEnv] = 'test-secret'
  try {
    const noId = await call({}, { 'x-metrica-secret': 'test-secret' })
    assert.equal(noId.status, 400)
    const wrong = await call({ 'data[FIELDS][ID]': '12a' }, { 'x-metrica-secret': 'test-secret' })
    assert.equal(wrong.status, 400)
    const ignored = await call({ event: 'ONCRMDEALADD', 'data[FIELDS][ID]': '500' }, { 'x-metrica-secret': 'test-secret' })
    assert.equal(ignored.status, 200)
    assert.deepEqual(await ignored.json(), { accepted: true, ignored: true })
    const wrongSecret = await call({ 'data[FIELDS][ID]': '500' }, { 'x-metrica-secret': 'other' })
    assert.equal(wrongSecret.status, 401)
  } finally {
    if (previous === undefined) delete process.env[offlineConversionSecretEnv]
    else process.env[offlineConversionSecretEnv] = previous
  }
})
