import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const root = new URL('../../', import.meta.url)

test('desktop and mobile catalog use the approved banner with matching accessible terms', async () => {
  const image = await readFile(new URL('public/head_bunner.png', root))
  assert.equal(createHash('sha256').update(image).digest('hex'), '0326a5f519a24cc64212cea5641d405bad14367b3e016d99b643ea392f159355')
  assert.equal(image.readUInt32BE(16), 866)
  assert.equal(image.readUInt32BE(20), 288)
  const mobile = await readFile(new URL('public/promo/mobile_banner_ipoteka.png', root))
  assert.equal(createHash('sha256').update(mobile).digest('hex'), '99df631882ef33f43b93222d7b6ff2c5b8bff13ba378951927ebf7a3bb06400b')
  assert.equal(mobile.readUInt32BE(16), 373)
  assert.equal(mobile.readUInt32BE(20), 84)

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

test('catalog dialog has the new deadline and no slots while other placements retain their terms', async () => {
  const component = await readFile(new URL('src/components/project-passport-concept.tsx', root), 'utf8')
  const deadline = component.match(/<li>Получите одобрение до \{(isCatalogBanner \? '31' : '11')\} декабря<\/li>/)
  assert.ok(deadline)
  const slots = component.match(/\{(!isCatalogBanner) && <li>Осталось <span className="passport-concept__mortgage-slots">2 из 11<\/span> мест<\/li>\}/)
  assert.ok(slots)
  for (const isCatalogBanner of [true, false]) {
    assert.equal(Function('isCatalogBanner', `return ${deadline[1]}`)(isCatalogBanner), isCatalogBanner ? '31' : '11')
    assert.equal(Function('isCatalogBanner', `return ${slots[1]}`)(isCatalogBanner), !isCatalogBanner)
  }
})
