import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PUBLIC_MEDIA_PAGE_DEFAULT, PUBLIC_MEDIA_PAGE_MAX, PUBLIC_MEDIA_TOTAL_MAX, restrictPublicMediaList } from '../src/collections/Media'

type ListArgs = { limit?: number; page?: number; pagination?: boolean; select?: Record<string, boolean> }

function run(args: ListArgs, request: { user?: unknown; payloadAPI?: string } = {}, overrideAccess = false) {
  return restrictPublicMediaList({
    args,
    collection: {} as never,
    context: {},
    operation: 'read',
    overrideAccess,
    req: { user: null, payloadAPI: 'REST', ...request } as never,
  } as never) as ListArgs
}

test('anonymous media list uses a bounded page and only public fields', () => {
  const result = run({ limit: undefined, page: undefined })
  assert.equal(result.limit, PUBLIC_MEDIA_PAGE_DEFAULT)
  assert.equal(result.page, 1)
  assert.equal(result.pagination, true)
  assert.deepEqual(result.select, { id: true, url: true, filename: true, width: true, height: true, mimeType: true, alt: true })
  assert.equal('filesize' in (result.select ?? {}), false)
})

// Payload собирает url из filename в afterRead: если filename снова убрать из
// select, у каждой записи с файлом останется пустая ссылка.
test('anonymous media record keeps a file url when a filename exists', () => {
  const select = run({ limit: undefined }).select ?? {}
  const shown = Object.fromEntries(
    Object.entries({ id: 7, filename: 'house.webp', width: 1600, height: 900, mimeType: 'image/webp', alt: 'Дом', filesize: 123456 })
      .filter(([field]) => select[field]),
  )
  const url = shown.filename ? `/api/media/file/${shown.filename}` : null
  assert.equal(url, '/api/media/file/house.webp')
  assert.equal('filesize' in shown, false)
})

test('anonymous media list caps page size and total pages', () => {
  const result = run({ limit: 1000, page: 99 })
  assert.equal(result.limit, PUBLIC_MEDIA_PAGE_MAX)
  assert.equal(result.page, Math.ceil(PUBLIC_MEDIA_TOTAL_MAX / PUBLIC_MEDIA_PAGE_MAX))
  assert.equal(result.pagination, true)
})

test('staff and Local API keep the full-list behaviour', () => {
  const args: ListArgs = { limit: 1000, page: 4 }
  assert.equal(run(args, { user: { id: 1 } }), args)
  assert.equal(run(args, { payloadAPI: 'local' }), args)
  assert.equal(run(args, {}, true), args)
})

test('single-document reads are not paginated', () => {
  const args: ListArgs = {}
  assert.equal(run(args), args)
})
