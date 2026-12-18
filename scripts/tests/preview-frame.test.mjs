import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { proxy } from '../../src/proxy.ts'
import { previewFrameAncestors } from '../../src/lib/preview-frame.ts'

// Cold managed redirects are irrelevant here and must not touch the network.
process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG = '1'
process.env.NODE_ENV = 'production'
process.env.CMS_PUBLIC_URL = 'https://cms.avgst.ru'
delete process.env.CMS_PREVIEW_FRAME_ANCESTORS

after(() => {
  delete process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG
})

const request = url => proxy(new NextRequest(url, { headers: { host: 'avgst.ru' } }))

test('preview pages allow framing only by configured CMS origins', async () => {
  const response = await request('https://avgst.ru/?cmsPreview=1')
  assert.equal(response.headers.get('content-security-policy'), 'frame-ancestors https://cms.avgst.ru')
  assert.equal(response.headers.get('x-frame-options'), null)
})

test('every other page keeps the deny header', async () => {
  const response = await request('https://avgst.ru/')
  assert.equal(response.headers.get('x-frame-options'), 'DENY')
  assert.equal(response.headers.get('content-security-policy'), null)
})

test('extra origins come from config; wildcards, paths and http are rejected in production', () => {
  const env = {
    NODE_ENV: 'production',
    CMS_PUBLIC_URL: 'https://cms.avgst.ru',
    CMS_PREVIEW_FRAME_ANCESTORS: 'https://cms-stand.avgst.ru, http://cms.avgst.ru, *, https://cms-stand.avgst.ru/auth',
  }
  assert.equal(previewFrameAncestors(env), 'https://cms.avgst.ru https://cms-stand.avgst.ru')
})

test('local CMS origins are added only outside production', () => {
  const env = { NODE_ENV: 'development', CMS_PUBLIC_URL: 'http://localhost:3001' }
  assert.equal(previewFrameAncestors(env), 'http://localhost:3001 http://127.0.0.1:3001')
})
