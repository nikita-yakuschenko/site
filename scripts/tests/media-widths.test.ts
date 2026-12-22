import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { IMAGE_WIDTHS, optimizedSrc, optimizedSrcSet } from '../../src/lib/media'

const cmsPhoto = 'https://cms.avgst.ru/api/media/file/house.webp'
const requestedWidth = (url: string) => Number(new URL(url, 'https://avgst.ru').searchParams.get('w'))

test('the optimizer serves exactly the CMS frame widths, so the site asks exactly those', () => {
  assert.deepEqual(IMAGE_WIDTHS, [384, 828, 1200, 1920])
  const config = readFileSync(new URL('../../next.config.ts', import.meta.url), 'utf8')
  assert.match(config, /deviceSizes: \[\.\.\.IMAGE_WIDTHS\]/)
  assert.match(config, /imageSizes: \[\]/)
  const srcset = optimizedSrcSet(cmsPhoto, [384, 640, 828, 1080, 1920, 2048]).split(',').map(part => {
    const [url = '', descriptor = ''] = part.trim().split(/\s+/)
    return { width: requestedWidth(url), descriptor }
  })
  assert.deepEqual([...new Set(srcset.map(entry => entry.width))], [...IMAGE_WIDTHS])
  for (const entry of srcset) assert.equal(entry.descriptor, `${entry.width}w`)
  for (const width of [256, 640, 1079, 1080, 1921, 2048]) {
    assert.ok(IMAGE_WIDTHS.includes(requestedWidth(optimizedSrc(cmsPhoto, width))), `width ${width}`)
  }
})
