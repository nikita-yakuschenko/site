import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preserveProjectState, releaseProjectHeroSlot } from '../src/config/project-publication'
import { projectPublicationStatus } from '../src/config/project-publication-status'
import { projectHeroSlotTransferredMessage, projectHeroSlotTransferHolder } from '../src/config/project-hero-slot'
import { projectChangeEffects } from '../src/collections/Projects'

test('saving outdated editorial versions preserves live counters and distinguishes unpublication', async () => {
  const row = { code: 'ORIGINAL', _status: 'published', unpublished_at: null, like_count: '4', share_count: '3', view_count: '120', like_voters: ['visitor'], share_voters: ['share'] }
  let queries = 0
  const db = { execute: async () => { queries++; return { rows: [row] } } }
  const req = { transactionID: Promise.resolve('tx'), payload: { db: { sessions: { tx: { db } }, drizzle: { execute: () => { throw new Error('Must use saving transaction') } } } } }
  const save = (data: Record<string, unknown>) => preserveProjectState({ operation: 'update', data, originalDoc: { id: 1, viewCount: 0 }, req } as never)
  const result = await save({ _status: 'draft', viewCount: 0, code: 'ignored' })
  assert.equal(result.code, 'ORIGINAL'); assert.equal(result.viewCount, 120); assert.equal(result.likeCount, 4); assert.equal(result.shareCount, 3)
  assert.deepEqual(result.likeVoters, ['visitor']); assert.ok(result.unpublishedAt)
  assert.equal(projectPublicationStatus(result), 'unpublished')
  const date = result.unpublishedAt
  Object.assign(row, { _status: 'draft', unpublished_at: date })
  assert.equal((await save({ _status: 'draft' })).unpublishedAt, date)
  assert.equal((await save({ _status: 'published' })).unpublishedAt, null)
  assert.equal(queries, 3)
  assert.equal(projectPublicationStatus({ _status: 'draft' }), 'draft')
})

// Сырое SQL-выражение drizzle несёт текст по частям, а значения — отдельными параметрами.
function readStatement(query: unknown) {
  const text: string[] = [], params: unknown[] = []
  const walk = (chunk: unknown): void => {
    if (typeof chunk === 'string') { text.push(chunk); return }
    if (typeof chunk === 'number' || typeof chunk === 'boolean' || chunk === null) { text.push('?'); params.push(chunk); return }
    if (Array.isArray(chunk)) { chunk.forEach(walk); return }
    if (!chunk || typeof chunk !== 'object') return
    const node = chunk as { queryChunks?: unknown[]; value?: unknown }
    if (node.queryChunks) { node.queryChunks.forEach(walk); return }
    if (Array.isArray(node.value) && node.value.every(part => typeof part === 'string')) { text.push(node.value.join('')); return }
    Object.values(node).forEach(walk)
  }
  walk(query)
  return { text: text.join(''), params }
}

test('публикация закреплённого проекта освобождает слот у прошлого держателя в своей транзакции', async () => {
  const statements: { text: string; params: unknown[] }[] = []
  const tx = { execute: async (query: unknown) => { statements.push(readStatement(query)); return { rows: [] } } }
  const req = { transactionID: Promise.resolve('tx'), payload: { db: { sessions: { tx: { db: tx } }, drizzle: { execute: () => { throw new Error('Must use saving transaction') } } } } }
  const save = (data: Record<string, unknown>) => releaseProjectHeroSlot({ operation: 'update', data, originalDoc: { id: 24 }, req } as never)

  // Черновик живёт только в таблице версий и не может занять слот в каталоге.
  assert.deepEqual(await save({ _status: 'draft', hero_product: 2 }), { _status: 'draft', hero_product: 2 })
  assert.equal(statements.length, 0)
  // Публикация без закрепления никого не сдвигает.
  await save({ _status: 'published', hero_product: null })
  assert.equal(statements.length, 0)

  // Публикация со слотом снимает его с прежнего проекта до записи базовой строки;
  // иначе projects_hero_product_idx отклонит сохранение вместе с новой обложкой.
  await save({ _status: 'published', hero_product: 2 })
  assert.equal(statements.length, 2)
  assert.match(statements[0].text, /pg_advisory_xact_lock/)
  assert.deepEqual(statements[0].params, [])
  assert.match(statements[1].text, /UPDATE projects SET hero_product = NULL WHERE hero_product = \? AND id <> \?/)
  assert.deepEqual(statements[1].params, [2, 24])
})

test('после публикации админка сообщает, от какого проекта перешло закрепление', () => {
  const pending = { slot: 2 as const, holder: 'Прованс 121' }
  // Публикация прошла, слот больше не у другого проекта — показываем сообщение.
  assert.equal(projectHeroSlotTransferHolder(pending, 2, null, true), 'Прованс 121')
  assert.equal(projectHeroSlotTransferredMessage('Прованс 121'), 'Проект опубликован. Закрепление в каталоге перешло от проекта «Прованс 121».')
  // До публикации, при другом занятом слоте и без конфликта сообщения нет.
  assert.equal(projectHeroSlotTransferHolder(pending, 2, null, false), null)
  assert.equal(projectHeroSlotTransferHolder(pending, 2, 'Прованс 121', true), null)
  assert.equal(projectHeroSlotTransferHolder(pending, 1, null, true), null)
  assert.equal(projectHeroSlotTransferHolder(null, 2, null, true), null)
})

test('после сохранения проекта сайт получает устаревший тег projects', () => {
  const tags: string[][] = []
  let mediaCleared = 0
  const doc = { id: 24 }
  assert.equal(projectChangeEffects(doc, list => tags.push(list), () => mediaCleared++), doc)
  assert.deepEqual(tags, [['projects']])
  assert.equal(mediaCleared, 1)
})
