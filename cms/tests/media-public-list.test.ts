import assert from 'node:assert/strict'
import { test } from 'node:test'
import { APIError } from 'payload'
import { PUBLIC_MEDIA_PAGE_DEFAULT, PUBLIC_MEDIA_PAGE_MAX, PUBLIC_MEDIA_TOTAL_MAX, restrictPublicMediaList } from '../src/collections/Media'

type ListArgs = { limit?: number; page?: number; pagination?: boolean; select?: Record<string, boolean>; where?: unknown; id?: unknown }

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

// Payload приводит id к числу до SQL: для `in` — parseFloat, для остальных
// операторов и пути /api/media/:id — Number. Строка из 87 склеенных id
// (104…132, без разделителей) превращается в 1.04e+86, Postgres получает её
// как «1.04e+86» и отвергает: колонка media.id — integer. Ошибка из отчёта:
// invalid input syntax for type integer: 1.041051061071081e+86.
// Проверка ниже воспроизводит именно это преобразование, а не подставленную строку.
test('exponential id from where never reaches Postgres', () => {
  const glued = Array.from({ length: 29 }, (_, index) => 104 + index).join('')
  assert.equal(glued.length, 87)
  assert.equal(typeof Number(glued), 'number')
  assert.ok(Number(glued) > 1e86)
  assert.equal(String(Number(glued)), '1.041051061071081e+86')
  const longToken = `1.04${'0'.repeat(84)}`
  const invalid: ListArgs[] = [
    { where: { id: { equals: '1.04e+86' } } },
    { where: { id: { in: '1.04e+86' } } },
    { where: { id: { equals: 1.04e86 } } },
    { where: { id: { in: [7, longToken] } } },
    { where: { and: [{ id: { not_in: '7,1.04e+86' } }] } },
  ]
  for (const args of invalid) {
    assert.throws(() => run(args), (error: unknown) => error instanceof APIError && error.status === 400)
  }
})

test('integer id filters on media stay unchanged', () => {
  const args: ListArgs = { limit: 10, where: { and: [{ id: { in: [7, 8] } }, { id: { equals: '9' } }, { id: { exists: true } }] } }
  const result = run(args)
  assert.deepEqual(result.where, args.where)
  assert.equal(result.limit, 10)
})

// Тот же путь, что в логе: GET /api/media/104…132 (87 цифр). Проверка стоит
// в beforeOperation, который Payload вызывает до executeAccess и db.findOne,
// поэтому кривой id отсекается без запроса к Postgres.
test('malformed media id in the path gets 400 before any query', () => {
  const glued = Array.from({ length: 29 }, (_, index) => 104 + index).join('')
  for (const id of [glued, '1.04e+86', 'abc', '1.5', '-7', '0', '']) {
    assert.throws(() => run({ id }), (error: unknown) => error instanceof APIError && error.status === 400)
  }
})

test('normal media id in the path passes through to the usual 200/404', () => {
  const args: ListArgs = { id: '7' }
  assert.equal(run(args), args)
  const numeric: ListArgs = { id: 7 }
  assert.equal(run(numeric), numeric)
})
