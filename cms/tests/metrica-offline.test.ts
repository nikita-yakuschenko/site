import test from 'node:test'
import assert from 'node:assert/strict'
import {
  apiTimestamp,
  buildOfflineCsv,
  conversionJournal,
  dealIdentifier,
  isConversionStage,
  planOfflineConversions,
  runOfflineConversions,
  sendDealConversion,
  type EventDeal,
  type OfflineDeal,
  type PlanRow,
  type UploadRow,
} from '../src/metrica/offline'
import { offlineConversionGoal } from '../src/config/metrica-offline'

const now = new Date('2026-12-30T12:00:00Z')
const deal = (id: string, overrides: Partial<OfflineDeal> = {}): OfflineDeal => ({
  id,
  dateModify: '2026-12-29T18:30:00+03:00',
  stageId: 'UC_L2ILFH',
  counterId: '96524478',
  ymUid: '',
  clientId: '',
  yclid: '',
  ...overrides,
})

test('конверсией считаются рабочие стадии от «ДСП подписан», провальные — нет', () => {
  for (const stage of ['UC_L2ILFH', 'UC_PEXHGH', 'UC_03C2D5', 'UC_G53OJ9', 'UC_KSYQA5', 'UC_0C1YQY', 'UC_WGYTXO', 'WON']) assert.equal(isConversionStage(stage), true, stage)
  for (const stage of ['NEW', 'UC_KF4ZAT', 'LOSE', 'C85:UC_L2ILFH', '']) assert.equal(isConversionStage(stage), false, stage)
})

test('идентификатор выбирается по приоритету: ym_uid, client_id, yclid', () => {
  assert.deepEqual(dealIdentifier(deal('1', { ymUid: 'uid', clientId: 'cid', yclid: 'ycl' })), { value: 'uid', type: 'client_id' })
  assert.deepEqual(dealIdentifier(deal('2', { clientId: 'cid', yclid: 'ycl' })), { value: 'cid', type: 'client_id' })
  assert.deepEqual(dealIdentifier(deal('3', { yclid: 'ycl' })), { value: 'ycl', type: 'yclid' })
  assert.equal(dealIdentifier(deal('4')), null)
})

test('план пропускает уже отправленные, без счётчика, без идентификатора и старше 21 дня', () => {
  const { rows, report } = planOfflineConversions([
    deal('sent'),
    deal('no-counter', { counterId: '' }),
    deal('no-identifier'),
    deal('old', { dateModify: '2026-11-01T10:00:00+03:00', ymUid: 'uid-old' }),
    deal('uid', { ymUid: 'uid-1' }),
    deal('yclid', { yclid: 'ycl-1' }),
    deal('cid', { clientId: 'cid-1' }),
  ], new Set(['sent']), now)
  assert.equal(report.scanned, 7)
  assert.equal(report.alreadySent, 1)
  assert.equal(report.withoutCounter, 1)
  assert.equal(report.withoutIdentifier, 1)
  assert.equal(report.tooOld, 1)
  assert.equal(report.ready, 3)
  assert.deepEqual(report.byCounter, { '96524478': 3 })
  assert.deepEqual(rows.map(row => [row.dealId, row.type, row.value]), [
    ['uid', 'client_id', 'uid-1'],
    ['yclid', 'yclid', 'ycl-1'],
    ['cid', 'client_id', 'cid-1'],
  ])
  assert.equal(rows[0].goal, 'dsp_signed')
  assert.equal(rows[0].dateTime, '1798558200')
  assert.equal(report.skipped.length, 3)
})

test('CSV офлайн-конверсий: заголовок Метрики, client_id и yclid в своих колонках', () => {
  const csv = buildOfflineCsv([
    { dealId: '1', goal: 'dsp_signed', type: 'client_id', value: 'uid-1', dateTime: '1798558200' },
    { dealId: '2', goal: 'dsp_signed', type: 'yclid', value: 'ycl-1', dateTime: '1798558200' },
  ])
  assert.equal(csv, [
    'ClientId,Yclid,Target,DateTime',
    'uid-1,,dsp_signed,1798558200',
    ',ycl-1,dsp_signed,1798558200',
  ].join('\n'))
})

test('DateTime — Unix Time Stamp в секундах, часовой пояс не влияет', () => {
  assert.equal(apiTimestamp('2026-12-29T15:30:00Z'), '1798558200')
  assert.equal(apiTimestamp('2026-12-29T18:30:00+03:00'), '1798558200')
  assert.equal(apiTimestamp('2026-12-29T23:30:00+03:00'), '1798576200')
  assert.equal(apiTimestamp('не дата'), '')
})

test('цель задаётся одной переменной METRICA_OFFLINE_GOAL, по умолчанию dsp_signed', () => {
  const saved = process.env.METRICA_OFFLINE_GOAL
  try {
    delete process.env.METRICA_OFFLINE_GOAL
    assert.equal(offlineConversionGoal(), 'dsp_signed')
    process.env.METRICA_OFFLINE_GOAL = 'other_goal'
    assert.equal(offlineConversionGoal(), 'other_goal')
  } finally {
    if (saved === undefined) delete process.env.METRICA_OFFLINE_GOAL
    else process.env.METRICA_OFFLINE_GOAL = saved
  }
})

test('выключенная отправка считает и не трогает Метрику и журнал', async () => {
  const report = await runOfflineConversions({
    readDeals: async () => [deal('1', { ymUid: 'uid-1' })],
    sentDealIds: async () => new Set(),
    markSent: async () => { throw new Error('не должно вызываться') },
    upload: async () => { throw new Error('не должно вызываться') },
    send: false,
    token: '',
    now,
  })
  assert.equal(report.sendEnabled, false)
  assert.equal(report.ready, 1)
  assert.equal(report.sent, 0)
})

test('отправка одной выгрузкой на счётчик и помечает сделки', async () => {
  const uploads: { counterId: string, rows: number }[] = []
  const marked: string[] = []
  const report = await runOfflineConversions({
    readDeals: async () => [
      deal('1', { ymUid: 'uid-1' }),
      deal('2', { clientId: 'cid-1' }),
      deal('3', { yclid: 'ycl-1' }),
    ],
    sentDealIds: async () => new Set(),
    markSent: async row => { marked.push(row.dealId) },
    upload: async (counterId, rows) => { uploads.push({ counterId, rows: rows.length }) },
    send: true,
    token: 'test-token',
    now,
  })
  assert.equal(report.sent, 3)
  assert.deepEqual(marked.sort(), ['1', '2', '3'])
  assert.deepEqual(uploads, [{ counterId: '96524478', rows: 3 }])
})

test('повторный запуск не отправляет уже помеченную сделку', async () => {
  let uploads = 0
  const report = await runOfflineConversions({
    readDeals: async () => [deal('1', { ymUid: 'uid-1' })],
    sentDealIds: async () => new Set(['1']),
    markSent: async () => undefined,
    upload: async () => { uploads++ },
    send: true,
    token: 'test-token',
    now,
  })
  assert.equal(uploads, 0)
  assert.equal(report.alreadySent, 1)
  assert.equal(report.ready, 0)
})

const eventDeal = (overrides: Partial<EventDeal> = {}): EventDeal => ({ ...deal('500'), categoryId: '0', ymUid: 'uid-500', ...overrides })
const conversionDeps = (overrides: Partial<Parameters<typeof sendDealConversion>[1]> = {}) => {
  const calls = { claims: 0, uploads: [] as { counterId: string, rows: number }[], finishes: [] as { dealId: string, status: string, error?: string }[] }
  const deps = {
    readDeal: async () => eventDeal(),
    isSent: async () => false,
    claim: async (row: PlanRow) => { calls.claims++; return row.dealId === '500' },
    finish: async (dealId: string, status: 'sent' | 'failed', error?: string) => { calls.finishes.push({ dealId, status, error }) },
    upload: async (counterId: string, rows: UploadRow[]) => { calls.uploads.push({ counterId, rows: rows.length }) },
    send: true,
    token: 'test-token',
    now,
    ...overrides,
  }
  return { calls, deps }
}

test('событие по сделке: отправка одной конверсии и отметка в журнале', async () => {
  const { calls, deps } = conversionDeps()
  const result = await sendDealConversion('500', deps)
  assert.equal(result.status, 'sent')
  assert.equal(result.counterId, '96524478')
  assert.deepEqual(calls.uploads, [{ counterId: '96524478', rows: 1 }])
  assert.deepEqual(calls.finishes, [{ dealId: '500', status: 'sent', error: undefined }])
})

test('событие по сделке: выключенный флаг не отправляет и не пишет журнал', async () => {
  const { calls, deps } = conversionDeps({ send: false })
  const result = await sendDealConversion('500', deps)
  assert.equal(result.status, 'skipped')
  assert.equal(result.reason, 'отправка выключена')
  assert.equal(calls.claims, 0)
  assert.equal(calls.uploads.length, 0)
  assert.equal(calls.finishes.length, 0)
})

test('событие по сделке: чужая воронка, не та стадия и отсутствие сделки не отправляют', async () => {
  assert.equal((await sendDealConversion('500', conversionDeps({ readDeal: async () => eventDeal({ categoryId: '1' }) }).deps)).reason, 'сделка в другой воронке')
  assert.equal((await sendDealConversion('500', conversionDeps({ readDeal: async () => eventDeal({ stageId: 'NEW' }) }).deps)).reason, 'стадия не входит в конверсии')
  const missing = await sendDealConversion('500', conversionDeps({ readDeal: async () => null }).deps)
  assert.equal(missing.status, 'skipped')
  assert.equal(missing.reason, 'сделка не найдена')
})

test('событие по сделке: без счётчика и без идентификатора — пропуск с причиной из плана', async () => {
  const noCounter = await sendDealConversion('500', conversionDeps({ readDeal: async () => eventDeal({ counterId: '' }) }).deps)
  assert.equal(noCounter.reason, 'нет счётчика Метрики')
  const noIdentifier = await sendDealConversion('500', conversionDeps({ readDeal: async () => eventDeal({ ymUid: '' }) }).deps)
  assert.equal(noIdentifier.reason, 'нет ym_uid, client_id или yclid')
})

test('событие по сделке: уже отправлено или занято параллельным запросом — дубль без выгрузки', async () => {
  const sent = conversionDeps({ isSent: async () => true })
  assert.equal((await sendDealConversion('500', sent.deps)).status, 'duplicate')
  assert.equal(sent.calls.uploads.length, 0)
  const busy = conversionDeps({ claim: async () => false })
  const result = await sendDealConversion('500', busy.deps)
  assert.equal(result.status, 'duplicate')
  assert.equal(result.reason, 'отправка уже идёт')
  assert.equal(busy.calls.uploads.length, 0)
})

test('событие по сделке: отказ Метрики пишется в журнал и возвращается ошибкой', async () => {
  const { calls, deps } = conversionDeps({
    upload: async () => { throw new Error('Метрика отклонила выгрузку счётчика 96524478: HTTP 400 bad goal') },
  })
  const result = await sendDealConversion('500', deps)
  assert.equal(result.status, 'failed')
  assert.match(String(result.reason), /HTTP 400/)
  assert.deepEqual(calls.finishes, [{ dealId: '500', status: 'failed', error: 'Метрика отклонила выгрузку счётчика 96524478: HTTP 400 bad goal' }])
})

test('событие по сделке: без токена Метрики отправка не начинается', async () => {
  const { calls, deps } = conversionDeps({ token: '' })
  const result = await sendDealConversion('500', deps)
  assert.equal(result.status, 'failed')
  assert.match(String(result.reason), /METRIKA_ACCESS_TOKEN/)
  assert.equal(calls.claims, 0)
})

// Журнал: строка на сделку, повторный захват идёт только после отказа Метрики.
const journalPayload = (rows: Record<string, { id: number, dealId: string, status: string }>) => {
  const docs = Object.values(rows).map(row => ({ ...row }))
  const calls = { created: 0, updated: 0 }
  const payload = {
    find: async (args?: { where?: { dealId?: { equals?: string }, status?: { equals?: string } } }) => {
      const dealId = args?.where?.dealId?.equals
      const status = args?.where?.status?.equals
      return { docs: docs.filter(doc => (!dealId || doc.dealId === dealId) && (!status || doc.status === status)) }
    },
    create: async ({ data }: { data: Record<string, string> }) => {
      calls.created++
      const doc = { id: 100 + docs.length, ...data }
      docs.push(doc as never)
      return doc
    },
    update: async ({ id, data }: { id: number, data: Record<string, string> }) => {
      calls.updated++
      const doc = docs.find(item => item.id === id)!
      Object.assign(doc, data)
      return doc
    },
  }
  return { payload, calls, docs }
}
const planRow = { dealId: '500', counterId: '96524478', goal: 'dsp_signed', value: 'uid-500', kind: 'ClientId', date: 1700000000 } as unknown as PlanRow

test('журнал: строку можно занять только новую или после отказа', async () => {
  for (const status of ['sent', 'sending']) {
    const { payload, calls } = journalPayload({ 500: { id: 1, dealId: '500', status } })
    assert.equal(await conversionJournal(payload as never).claim(planRow), false, status)
    assert.deepEqual(calls, { created: 0, updated: 0 })
  }
  const failed = journalPayload({ 500: { id: 1, dealId: '500', status: 'failed' } })
  assert.equal(await conversionJournal(failed.payload as never).claim(planRow), true)
  assert.deepEqual(failed.calls, { created: 0, updated: 1 })
  const fresh = journalPayload({})
  assert.equal(await conversionJournal(fresh.payload as never).claim(planRow), true)
  assert.deepEqual(fresh.calls, { created: 1, updated: 0 })
})

test('журнал: отметка об отправке ставится по строке сделки, в отправленные сделки попадают только sent', async () => {
  const { payload, docs } = journalPayload({
    500: { id: 1, dealId: '500', status: 'sending' },
    501: { id: 2, dealId: '501', status: 'sent' },
    502: { id: 3, dealId: '502', status: 'failed' },
  })
  const journal = conversionJournal(payload as never)
  await journal.finish('500', 'sent')
  assert.equal(docs.find(doc => doc.dealId === '500')!.status, 'sent')
  assert.deepEqual(await journal.sentDealIds(), new Set(['501', '500']))
})
