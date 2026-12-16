import assert from 'node:assert/strict'
import test from 'node:test'
import { uniqueFileName } from '../src/collections/Media'

test('перезаливка даёт другое имя и сохраняет расширение', async () => {
  const first = uniqueFileName('House Photo.JPG')
  await new Promise(resolve => setTimeout(resolve, 2))
  const second = uniqueFileName('House Photo.JPG')
  assert.notEqual(first, second)
  for (const name of [first, second]) assert.match(name, /^housephoto-[0-9a-z]+-[0-9a-f]{4}\.jpg$/)
})

test('имя без расширения остаётся без точки, кириллица даёт запасное имя', () => {
  assert.match(uniqueFileName('logo'), /^logo-[0-9a-z]+-[0-9a-f]{4}$/)
  assert.match(uniqueFileName('домик.JPG'), /^file-[0-9a-z]+-[0-9a-f]{4}\.jpg$/)
})
