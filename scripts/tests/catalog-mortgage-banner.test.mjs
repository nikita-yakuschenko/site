import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const root = new URL('../../', import.meta.url)

test('desktop and mobile catalog use the approved banner with matching accessible terms', async () => {
  const image = await readFile(new URL('public/head_bunner.png', root))
  assert.equal(createHash('sha256').update(image).digest('hex'), '7bd61cb88fdcc2a1a3bd27fd2d32164a991e7418881a77ae095f41bd9b858f46')
  assert.equal(image.readUInt32BE(16), 866)
  assert.equal(image.readUInt32BE(20), 288)
  const mobile = await readFile(new URL('public/promo/mobile_banner_ipoteka.png', root))
  assert.equal(createHash('sha256').update(mobile).digest('hex'), '1d98bd50a104f3c8803034483d91fc2a0e2f8f257d26d6e363846a095b587271')
  assert.equal(mobile.readUInt32BE(16), 373)
  assert.equal(mobile.readUInt32BE(20), 84)
  const journalBanner = await readFile(new URL('public/promo/banner_ipoteka.png', root))
  assert.equal(createHash('sha256').update(journalBanner).digest('hex'), '7bd61cb88fdcc2a1a3bd27fd2d32164a991e7418881a77ae095f41bd9b858f46')
  assert.equal(journalBanner.readUInt32BE(16), 866)
  assert.equal(journalBanner.readUInt32BE(20), 288)

  const page = await readFile(new URL('src/app/catalog/page.tsx', root), 'utf8')
  const banners = [...page.matchAll(/catalogBanner=\{<Image src="([^"]+)" width=\{(?:mortgageBanner|mobileMortgageBanner).width\} height=\{(?:mortgageBanner|mobileMortgageBanner).height\} unoptimized\s+alt="([^"]+)"/g)]
  assert.equal(banners.length, 2)
  assert.equal(banners[0][1], '/head_bunner.png')
  assert.equal(banners[1][1], '/promo/mobile_banner_ipoteka.png')
  for (const [, , alt] of banners) {
    assert.match(alt, /до 31 декабря/)
    assert.doesNotMatch(alt, /11 декабря|Осталось|мест/)
  }
  const css = await readFile(new URL('src/app/catalog/catalog.css', root), 'utf8')
  assert.match(css, /\.catalog__mortgage-trigger img\s*\{\s*display: block; width: 100%; height: auto;\s*\}/)
})

test('every mortgage placement announces the 31 December deadline and no slot count', async () => {
  const component = await readFile(new URL('src/components/project-passport-concept.tsx', root), 'utf8')
  assert.match(component, /<li>Получите одобрение до 31 декабря<\/li>/)
  assert.doesNotMatch(component, /11 декабря|Осталось|из 11|mortgage-slots|'31' : '11'/)

  const componentCss = await readFile(new URL('src/components/project-passport-concept.css', root), 'utf8')
  assert.doesNotMatch(componentCss, /mortgage-slots/)

  const journal = await readFile(new URL('src/app/journal/journal-inserts.tsx', root), 'utf8')
  assert.match(journal, /до 31 декабря/)
  assert.doesNotMatch(journal, /11 декабря|Осталось|из 11/)
})
