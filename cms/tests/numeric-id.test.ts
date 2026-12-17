import assert from 'node:assert/strict'
import { test } from 'node:test'
import { APIError } from 'payload'
import { NUMERIC_ID_MAX, requireNumericId, withNumericIdGuard } from '../src/collections/numeric-id'

// Ровно тот id из лога: 29 трёхзначных id, склеенных без разделителей,
// 87 цифр. Payload приводит его к числу 1.041051061071081e+86, и Postgres
// отвечает invalid input syntax for type integer.
const glued = Array.from({ length: 29 }, (_, index) => 104 + index).join('')

function runGuard(args: Record<string, unknown>, operation = 'read') {
  return requireNumericId({
    args,
    collection: {} as never,
    context: {},
    operation,
    overrideAccess: true,
    req: {} as never,
  } as never)
}

test('glued numeric id is rejected with 400 before the query', () => {
  assert.equal(glued.length, 87)
  const parsed = Number.parseFloat(glued)
  assert.ok(parsed > 1e86)
  for (const id of [parsed, glued, 'abc', '1.5', -7, 0, String(NUMERIC_ID_MAX + 1)]) {
    assert.throws(() => runGuard({ id }), (error: unknown) => error instanceof APIError && error.status === 400)
  }
})

test('valid numeric ids and other operations pass the guard', () => {
  for (const id of [1, 7, '7', String(NUMERIC_ID_MAX)]) assert.doesNotThrow(() => runGuard({ id }))
  assert.doesNotThrow(() => runGuard({}))
  assert.doesNotThrow(() => runGuard({ id: undefined }))
  assert.doesNotThrow(() => runGuard({ id: 1.04e86 }, 'update'))
})

test('a collection with its own text id keeps its own rules', () => {
  const collection = { slug: 'custom', fields: [{ name: 'id', type: 'text' }] } as never
  assert.equal(withNumericIdGuard(collection), collection)
})

test('the guard is put on every collection of the CMS config', async () => {
  // Конфиг читает окружение при импорте; значения задаём явно, чтобы тест не
  // зависел от окружения машины.
  process.env.DATABASE_URL = 'postgresql://localhost/cms'
  process.env.PAYLOAD_SECRET = 'x'.repeat(48)
  process.env.CMS_PUBLIC_URL = 'https://cms.avgst.ru'
  const { default: configPromise } = await import('../src/payload.config')
  const config = await configPromise
  // payload-kv и служебные коллекции Payload добавляет сам, у них нет
  // публичного REST-доступа к контенту и своего кода в cms/src.
  const content = config.collections.filter(collection => !collection.slug.startsWith('payload-'))
  assert.ok(content.length > 10)
  for (const collection of content) {
    const hooks = collection.hooks?.beforeOperation ?? []
    assert.equal(hooks[0], requireNumericId, collection.slug)
  }
})

test('internal Local API calls with numeric ids still pass every read hook', async () => {
  const { default: configPromise } = await import('../src/payload.config')
  const config = await configPromise
  const content = config.collections.filter(collection => !collection.slug.startsWith('payload-'))
  // Внутренние вызовы payload.findByID из кода CMS передают число и работают с
  // overrideAccess: true — ровно как здесь. Хук не должен принять такой id за мусор.
  for (const collection of content) {
    for (const id of [1, 7, 123_456, NUMERIC_ID_MAX]) {
      for (const hook of collection.hooks?.beforeOperation ?? []) {
        await hook({
          args: { id },
          collection: collection as never,
          context: {},
          operation: 'read',
          overrideAccess: true,
          req: { payloadAPI: 'local' } as never,
        } as never)
      }
    }
  }
})
