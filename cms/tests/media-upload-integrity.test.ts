import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { APIError } from 'payload'
import { createMedia, isTruncatedImage, repairTruncatedImage } from '../src/collections/Media'

const source = { create: { width: 400, height: 300, channels: 3, background: '#8090a0' } } as const
const scan = Buffer.from([0xff, 0xda])

async function uploadHook(file: { name: string; data: Buffer }) {
  const hooks = createMedia({ directory: './media', uploadsEnabled: true }).hooks!
  const warnings: string[] = []
  const req = {
    context: {},
    file: { mimetype: 'image/jpeg', size: file.data.length, ...file },
    headers: new Headers({ 'content-length': String(file.data.length) }),
    payload: { logger: { warn: (message: string) => warnings.push(message) } },
  }
  const beforeValidate = hooks.beforeValidate![0] as unknown as (args: { data: Record<string, unknown>; req: unknown }) => Record<string, unknown>
  const run = async (data: Record<string, unknown> = {}) => {
    await (hooks.beforeOperation![0] as (args: { operation: string; req: unknown }) => Promise<void>)({ operation: 'create', req })
    return beforeValidate({ data, req })
  }
  return { req, run, warnings }
}

test('JPEG без EOI после первого скана считается обрезанным, полный — нет', async () => {
  const jpeg = await sharp(source).jpeg().toBuffer()
  assert.equal(isTruncatedImage(jpeg), false)
  assert.equal(isTruncatedImage(jpeg.subarray(0, jpeg.length - 2)), true)
})

test('прогрессивный JPEG с полным концом не считается обрезанным', async () => {
  const jpeg = await sharp(source).jpeg({ progressive: true }).toBuffer()
  assert.equal(isTruncatedImage(jpeg), false)
  assert.equal(isTruncatedImage(jpeg.subarray(0, jpeg.length - 2)), true)
})

test('встроенный EOI (превью EXIF) не выдаёт обрезанный JPEG за целый', async () => {
  const thumbnail = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#804040' } }).jpeg().toBuffer()
  const jpeg = await sharp(source).jpeg().toBuffer()
  const withPreview = Buffer.concat([thumbnail, jpeg])
  assert.equal(isTruncatedImage(withPreview), false)
  assert.equal(isTruncatedImage(Buffer.concat([thumbnail, jpeg.subarray(0, jpeg.length - 2)])), true)
})

test('PNG без завершающего IEND и WebP с недописанным RIFF считаются обрезанными', async () => {  const png = await sharp(source).png().toBuffer()
  assert.equal(isTruncatedImage(png), false)
  assert.equal(isTruncatedImage(png.subarray(0, png.length - 12)), true)
  const webp = await sharp(source).webp().toBuffer()
  assert.equal(isTruncatedImage(webp), false)
  assert.equal(isTruncatedImage(webp.subarray(0, Math.floor(webp.length / 2))), true)
})

test('файлы других форматов не трогаем: их по-прежнему проверяет sharp', () => {
  assert.equal(isTruncatedImage(Buffer.from('%PDF-1.7\n1 0 obj\n')), false)
  assert.equal(isTruncatedImage(Buffer.alloc(0)), false)
})

test('строгий разбор обрезанного JPEG падает, а восстановление даёт целую картинку', async () => {
  const jpeg = await sharp(source).jpeg().toBuffer()
  const cut = jpeg.subarray(0, jpeg.length - 2)
  await assert.rejects(sharp(cut).toBuffer(), /premature end of JPEG/)
  const repaired = await repairTruncatedImage(cut, 'jpeg')
  assert.ok(repaired)
  assert.equal(repaired.width, 400)
  assert.equal(repaired.height, 300)
  const decoded = await sharp(repaired.data).toBuffer({ resolveWithObject: true })
  assert.equal(decoded.info.width, 400)
  assert.equal(decoded.info.format, 'jpeg')
})

test('неполный JPEG загружается: файл восстановлен, редактор видит пометку с именем', async () => {
  const jpeg = await sharp(source).jpeg().toBuffer()
  const { req, run, warnings } = await uploadHook({ name: '141 зима главный.jpeg', data: jpeg.subarray(0, jpeg.length - 2) })
  const data = await run()
  assert.equal((req.file as { mimetype: string }).mimetype, 'image/jpeg')
  await sharp((req.file as { data: Buffer }).data).toBuffer()
  assert.match(String((req as { context: Record<string, unknown> }).context.mediaUploadWarning), /«141 зима главный\.jpeg»/)
  assert.match(String((req as { context: Record<string, unknown> }).context.mediaUploadWarning), /картинка восстановлена/)
  assert.equal(data.uploadWarning, (req as { context: Record<string, unknown> }).context.mediaUploadWarning)
  assert.ok(warnings.some((line) => line.startsWith('media upload repaired:') && line.includes('141 зима главный.jpeg')))
})

test('полный JPEG загружается без пометки и снимает старую', async () => {
  const jpeg = await sharp(source).jpeg().toBuffer()
  const { run, warnings } = await uploadHook({ name: 'clean.jpg', data: jpeg })
  const data = await run({ uploadWarning: 'старая пометка' })
  assert.equal(data.uploadWarning, null)
  assert.equal(warnings.length, 0)
})

test('не спасаемый обрыв у начала файла даёт 400 с именем и причиной', async () => {
  const jpeg = await sharp(source).jpeg().toBuffer()
  const cut = jpeg.subarray(0, jpeg.indexOf(scan) + 2)
  const { run, warnings } = await uploadHook({ name: 'IMG_0042.jpg', data: cut })
  await assert.rejects(run, (error: unknown) => {
    assert.ok(error instanceof APIError)
    assert.equal(error.status, 400)
    assert.match(error.message, /«IMG_0042\.jpg»/)
    assert.match(error.message, /пришёл не целиком/)
    return true
  })
  assert.ok(warnings.some((line) => line.startsWith('media upload truncated, recovery failed:') && line.includes('IMG_0042.jpg')))
})
