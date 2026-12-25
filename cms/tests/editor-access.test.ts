import test from 'node:test'
import assert from 'node:assert/strict'
import { editorDraftsOnly, keepBlockStatus, recordDraftWrite } from '../src/access/draft-publication'

type StaffRole = 'super-admin' | 'admin' | 'editor' | 'viewer'

function request(role?: StaffRole, draftWrite = false) {
  return {
    user: role ? { collection: 'users', id: 1 } : undefined,
    context: { draftWrite },
    payload: { findByID: async () => ({ id: 1, role: role ?? 'viewer', isBlocked: false }) },
  }
}

function run(args: { data?: Record<string, unknown>; draftWrite?: boolean; role?: StaffRole }) {
  return editorDraftsOnly({ data: args.data ?? {}, req: request(args.role, args.draftWrite) } as never)
}

function denied(error: unknown) {
  return Boolean(error) && (error as { status?: number }).status === 403
}

test('editor cannot publish a document', async () => {
  await assert.rejects(() => run({ role: 'editor', draftWrite: true, data: { _status: 'published' } }), denied)
})

test('editor cannot publish even through a draft request', async () => {
  await assert.rejects(() => run({ role: 'editor', draftWrite: true, data: { _status: 'published', title: 'Правка' } }), denied)
})

test('editor cannot write the main collection that the site reads', async () => {
  await assert.rejects(() => run({ role: 'editor', draftWrite: false, data: { _status: 'draft' } }), denied)
  await assert.rejects(() => run({ role: 'editor', data: { title: 'Без статуса' } }), denied)
})

test('editor keeps saving drafts and unpublishing attempts stay drafts', async () => {
  const data = { _status: 'draft', title: 'Черновик' }
  assert.deepEqual(await run({ role: 'editor', draftWrite: true, data }), data)
  assert.deepEqual(await run({ role: 'editor', draftWrite: true, data: { title: 'Без статуса' } }), { title: 'Без статуса' })
})

test('admin publishes and edits published documents', async () => {
  const data = { _status: 'published' }
  assert.deepEqual(await run({ role: 'admin', draftWrite: true, data }), data)
  assert.deepEqual(await run({ role: 'admin', draftWrite: false, data }), data)
  assert.deepEqual(await run({ role: 'super-admin', draftWrite: false, data }), data)
})

test('service writes without a user are not restricted', async () => {
  const data = { _status: 'published' }
  assert.deepEqual(await run({ draftWrite: false, data }), data)
})

function blockRun(args: {
  data?: Record<string, unknown>
  draftWrite?: boolean
  role?: StaffRole
  operation?: 'create' | 'update'
  originalDoc?: Record<string, unknown>
}) {
  return keepBlockStatus({
    data: args.data ?? {},
    operation: args.operation ?? 'update',
    originalDoc: args.originalDoc,
    req: request(args.role, args.draftWrite),
  } as never)
}

test('a saved block keeps the status the site already reads', async () => {
  // Без этого Payload записал бы в основную коллекцию draft и снял бы текст с сайта.
  assert.deepEqual(await blockRun({ role: 'admin', data: { title: 'Правка' }, originalDoc: { _status: 'published' } }), { title: 'Правка', _status: 'published' })
  assert.deepEqual(await blockRun({ role: 'admin', data: { title: 'Правка' }, originalDoc: { _status: 'draft' } }), { title: 'Правка', _status: 'draft' })
})

test('an explicit status and a draft save are left alone', async () => {
  const explicit = { _status: 'published' }
  assert.deepEqual(await blockRun({ role: 'admin', data: explicit, originalDoc: { _status: 'draft' } }), explicit)
  // Сохранение черновика не должно превращаться в публикацию.
  assert.deepEqual(await blockRun({ role: 'admin', draftWrite: true, data: { title: 'Черновик' }, originalDoc: { _status: 'published' } }), { title: 'Черновик' })
})

test('a block created by a script is published, a new editor block is not', async () => {
  assert.deepEqual(await blockRun({ operation: 'create', data: { title: 'Блок' } }), { title: 'Блок', _status: 'published' })
  assert.deepEqual(await blockRun({ role: 'editor', draftWrite: true, operation: 'create', data: { title: 'Блок' } }), { title: 'Блок' })
})

test('the draft flag is taken from the operation arguments', async () => {
  const req = request('editor')
  recordDraftWrite({ args: { draft: true }, req } as never)
  assert.equal((req.context as { draftWrite?: boolean }).draftWrite, true)
  recordDraftWrite({ args: {}, req } as never)
  assert.equal((req.context as { draftWrite?: boolean }).draftWrite, false)
})
