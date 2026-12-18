import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { APIError } from 'payload'
import { createMedia, isTruncatedImage } from '../src/collections/Media'

const source = { create: { width: 32, height: 32, channels: 3, background: '#8090a0' } } as const

function runUploadHook(file: { name: string; data: Buffer }) {
  const hook = createMedia({ directory: './media', uploadsEnabled: true }).hooks!.beforeOperation![0]!
  return hook({
    operation: 'create',
    req: {
      context: {},
      file: { mimetype: 'image/jpeg', size: file.data.length, ...file },
      headers: new Headers({ 'content-length': '999' }),
      payload: { logger: { warn() {} } },
    } as never,
  } as never)
}

test('JPEG без EOI после скана считается обрезанным', async () => {
  const jpeg = await sharp(source).jpeg().toBuffer()
  assert.equal(isTruncatedImage(jpeg), false)
  assert.equal(isTruncatedImage(jpeg.subarray(0, jpeg.length - 2)), true)
})

test('прогрессивный JPEG с полным концом не считается обрезанным', async () => {
  const jpeg = await sharp(source).jpeg({ progressive: true }).toBuffer()
  assert.equal(isTruncatedImage(jpeg), false)
})

test('PNG без завершающего IEND считается обрезанным', async () => {
  const png = await sharp(source).png().toBuffer()
  assert.equal(isTruncatedImage(png), false)
  assert.equal(isTruncatedImage(png.subarray(0, png.length - 12)), true)
})

test('WebP с недописанным RIFF-размером считается обрезанным', async () => {
  const webp = await sharp(source).webp().toBuffer()
  assert.equal(isTruncatedImage(webp), false)
  assert.equal(isTruncatedImage(webp.subarray(0, Math.floor(webp.length / 2))), true)
})

test('файлы других форматов не трогаем: их по-прежнему проверяет sharp', () => {
  assert.equal(isTruncatedImage(Buffer.from('%PDF-1.7\n1 0 obj\n')), false)
  assert.equal(isTruncatedImage(Buffer.alloc(0)), false)
})

test('обрезанный файл даёт 400 с именем файла вместо общей ошибки', async () => {
  const jpeg = await sharp(source).jpeg().toBuffer()
  assert.throws(() => runUploadHook({ name: 'IMG_0042.jpg', data: jpeg.subarray(0, jpeg.length - 2) }), (error: unknown) => {
    assert.ok(error instanceof APIError)
    assert.equal(error.status, 400)
    assert.match(error.message, /«IMG_0042\.jpg»/)
    assert.match(error.message, /пришёл не целиком/)
    return true
  })
  assert.doesNotThrow(() => runUploadHook({ name: 'IMG_0042.jpg', data: jpeg }))
})

