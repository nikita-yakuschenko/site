import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const brand = readFileSync(new URL('../src/components/Brand.tsx', import.meta.url), 'utf8')

// Payload renders the admin icon through next/og for GET /api/og. next/image is a
// client module there, so Satori fails with "Cannot access Image.toString on the
// server" instead of producing a picture.
test('admin Open Graph icon renders without client modules on the server', () => {
  assert.match(brand, /export function BrandIcon/)
  assert.doesNotMatch(brand, /from\s+['"]next\/image['"]/, 'next/image is a client module and breaks server-side OG rendering')
  assert.doesNotMatch(brand, /^\s*['"]use client['"]/m)
  assert.match(brand, /data:image\/svg\+xml/, 'the icon needs a source that the Satori renderer can load')
})
