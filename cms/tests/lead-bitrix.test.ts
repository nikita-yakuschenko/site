import test from 'node:test'
import assert from 'node:assert/strict'
import { deliverLead, deliveryOverriddenByEnv } from '../src/config/lead-adapters'
import { detectLeadType } from '../src/config/lead-classification'

const baseUrl = 'https://portal.example/rest/1/test-token'
const lead = {
  name: 'Александр',
  phone: '+79049220541',
  siteId: 'corporate',
  consent: true as const,
  formId: 'contacts-question',
  sourceUrl: 'https://avgst.ru/catalog/barnhouse-71',
  message: 'Интересует дом из бруса',
  meta: {
    region: 'msk',
    email: 'client@avgst.ru',
    projectName: 'Barnhouse 71',
    quizAnswers: [{ question: 'Когда планируете?', answer: 'В этом году' }],
    quizResult: 'Готов к сделке',
  },
}
const settings = { mode: 'bitrix' as const, url: baseUrl, bitrixCategoryId: '87', bitrixAssignedById: '5' }
const title = '[MSK] Новая заявка с сайта: Задать вопрос на странице Barnhouse 71'

type Call = { url: string; body: { fields: Record<string, unknown> } }

function fakeFetch(responses: Array<(body: Call['body']) => unknown>) {
  const calls: Call[] = []
  const request = (async (url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Call['body']
    calls.push({ url: String(url), body })
    const respond = responses[calls.length - 1]
    if (!respond) throw new Error(`unexpected network call: ${String(url)}`)
    return Response.json(respond(body))
  }) as typeof fetch
  return { calls, request }
}

function withEnv(values: Record<string, string | undefined>, work: () => Promise<void>) {
  const saved = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]))
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
  return work().finally(() => {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })
}

test('bitrix создаёт контакт, затем сделку в настроенной воронке с полями заявки', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  const { calls, request } = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  const result = await deliverLead(settings, lead, 'req-1', request)
  assert.equal(result.status, 'sent')
  assert.equal(result.externalId, '22')
  assert.equal(result.externalContactId, '11')
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, `${baseUrl}/crm.contact.add.json`)
  assert.deepEqual(calls[0].body, { fields: { NAME: 'Александр', PHONE: [{ VALUE: '+79049220541', VALUE_TYPE: 'WORK' }], EMAIL: [{ VALUE: 'client@avgst.ru', VALUE_TYPE: 'WORK' }] } })
  assert.equal(calls[1].url, `${baseUrl}/crm.deal.add.json`)
  const fields = calls[1].body.fields
  assert.equal(fields.TITLE, title)
  assert.equal(fields.CATEGORY_ID, 87)
  assert.equal(fields.STAGE_ID, 'C87:NEW')
  assert.equal(fields.CONTACT_ID, 11)
  assert.equal(fields.ASSIGNED_BY_ID, 5)
  assert.equal(fields.UF_CRM_1792569073285, 'https://avgst.ru/catalog/barnhouse-71')
  assert.equal(fields.UF_CRM_QUIZ_ANSWERS, 'Когда планируете?: В этом году')
  assert.equal(fields.UF_CRM_QUIZ_RESULT, 'Готов к сделке')
  assert.match(String(fields.COMMENTS), /Интересует дом из бруса/)
  assert.equal('SOURCE_DESCRIPTION' in fields, false)
}))

test('номер счётчика Метрики из заявки попадает в сделку, некорректный — нет', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  const { calls, request } = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 }), () => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, { ...lead, meta: { ...lead.meta, metricaCounterId: '96524478' } }, 'req-counter', request)
  assert.equal(calls[1].body.fields.UF_CRM_DEAL_AMO_NWITVQFVUSFJBKTY, '96524478')
  await deliverLead(settings, { ...lead, meta: { ...lead.meta, metricaCounterId: 'counter' } }, 'req-counter-bad', request)
  assert.equal('UF_CRM_DEAL_AMO_NWITVQFVUSFJBKTY' in calls[3].body.fields, false)
}))

test('ответы квиза из meta.answers попадают в UF_CRM_QUIZ_ANSWERS, старое имя не перекрывает их', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  const { calls, request } = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, { ...lead, meta: { region: 'msk', answers: { q1: 'Большой дом', q2: 'В этом году' }, quizAnswers: [{ question: 'Старый вопрос', answer: 'Старый ответ' }] } }, 'req-16', request)
  assert.equal(calls[1].body.fields.UF_CRM_QUIZ_ANSWERS, 'q1: Большой дом\nq2: В этом году')
}))

test('ответы квиза из серверной заявки: вопрос и подпись варианта', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  const answers = [{ key: 'term', title: 'Когда планируете?', value: 'year', label: 'В этом году' }]
  const { calls, request } = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, { ...lead, meta: { region: 'msk', answers } }, 'req-17', request)
  assert.equal(calls[1].body.fields.UF_CRM_QUIZ_ANSWERS, 'Когда планируете?: В этом году')
}))

test('без ответов квиза поле не отправляется и заявка не падает', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  for (const answers of [undefined, {}, [], '']) {
    const { calls, request } = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
    const result = await deliverLead(settings, { ...lead, meta: { region: 'msk', answers } }, 'req-18', request)
    assert.equal(result.status, 'sent')
    assert.equal('UF_CRM_QUIZ_ANSWERS' in calls[1].body.fields, false)
  }
}))

test('пустые поля не отправляются, заявка без квиза — норма', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined, LEAD_DELIVERY_CATEGORY: undefined, LEAD_DELIVERY_STAGE: undefined }, async () => {
  const plain = { ...lead, name: '', sourceUrl: undefined, meta: { region: 'msk' } }
  const { calls, request } = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead({ mode: 'bitrix', url: baseUrl, bitrixCategoryId: '87' }, plain, 'req-2', request)
  const contact = calls[0].body.fields
  assert.equal('NAME' in contact, false)
  assert.equal('EMAIL' in contact, false)
  const fields = calls[1].body.fields
  for (const key of ['NAME', 'ASSIGNED_BY_ID', 'UF_CRM_QUIZ_ANSWERS', 'UF_CRM_QUIZ_RESULT', 'UF_CRM_1792569073285', 'SOURCE_DESCRIPTION']) assert.equal(key in fields, false)
}))

test('заявка квиза с тестовой пометкой всё равно создаёт сделку в воронке', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined, LEAD_DELIVERY_CATEGORY: undefined }, async () => {
  const quizLead = {
    name: 'Тест',
    phone: '+79049220541',
    siteId: 'avgst',
    consent: true as const,
    formId: 'quiz:modulnye-doma',
    sourceUrl: 'https://avgst.ru/quiz/modular',
    message: 'Квиз «Модульные дома»: Посчитаем ипотеку под модульный дом\nКогда планируете начать строительство?: В течение года',
    meta: {
      region: 'msk',
      quiz: 'modulnye-doma',
      quizTitle: 'Модульные дома',
      quizResult: 'Посчитаем ипотеку под модульный дом',
      answers: [{ key: 'term', title: 'Когда планируете начать строительство?', value: 'year', label: 'В течение года' }],
    },
  }
  // Тип «тестовая» только для отображения в CMS: передача в CRM не меняется.
  assert.equal(detectLeadType(quizLead).leadType, 'test')
  const { calls, request } = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  const result = await deliverLead(settings, quizLead, 'req-19', request)
  assert.equal(result.status, 'sent')
  assert.equal(result.externalId, '22')
  const fields = calls[1].body.fields
  assert.equal(fields.TITLE, '[MSK] Новая заявка с сайта: Квиз - Модульные дома - Посчитаем ипотеку под модульный дом')
  assert.equal(fields.CATEGORY_ID, 87)
  assert.equal(fields.STAGE_ID, 'C87:NEW')
  assert.equal(fields.UF_CRM_QUIZ_ANSWERS, 'Когда планируете начать строительство?: В течение года')
  assert.equal(fields.UF_CRM_QUIZ_RESULT, 'Посчитаем ипотеку под модульный дом')
}))

test('префикс [DEV] и SOURCE_DESCRIPTION отправляются только при LEAD_DELIVERY_FORCE_TEST', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  const plain = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, lead, 'req-3', plain.request)
  assert.equal(plain.calls[1].body.fields.TITLE, title)
  assert.equal('SOURCE_DESCRIPTION' in plain.calls[1].body.fields, false)
  assert.equal(plain.calls[0].body.fields.NAME, 'Александр')
  process.env.LEAD_DELIVERY_FORCE_TEST = '1'
  const forced = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, lead, 'req-4', forced.request)
  assert.equal(forced.calls[1].body.fields.TITLE, `[DEV] ${title}`)
  assert.equal(forced.calls[1].body.fields.SOURCE_DESCRIPTION, 'dev-стенд')
  assert.equal(forced.calls[0].body.fields.NAME, '[DEV] Александр')
}))

test('пустое название сделки заменяется заглушкой, метка [DEV] только при LEAD_DELIVERY_FORCE_TEST', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  const plain = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, lead, 'req-14', plain.request, '')
  assert.equal(plain.calls[1].body.fields.TITLE, 'Заявка с сайта')
  process.env.LEAD_DELIVERY_FORCE_TEST = '1'
  const forced = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, lead, 'req-15', forced.request, '  ')
  assert.equal(forced.calls[1].body.fields.TITLE, '[DEV] Заявка с сайта')
}))

test('без воронки передача не выполняется и не ходит в сеть', () => withEnv({ LEAD_DELIVERY_CATEGORY: undefined }, async () => {
  const { calls, request } = fakeFetch([])
  await assert.rejects(deliverLead({ mode: 'bitrix', url: baseUrl }, lead, 'req-5', request), /integration-category-missing/)
  assert.equal(calls.length, 0)
}))

test('ответ Битрикс24 без result считается ошибкой передачи', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  const empty = fakeFetch([() => ({ result: 11 }), () => ({})])
  await assert.rejects(deliverLead(settings, lead, 'req-6', empty.request), /integration-delivery-failed/)
  const failed = fakeFetch([() => ({ result: 11 }), () => ({ error: 'ERROR_METHOD_CALL' })])
  await assert.rejects(deliverLead(settings, lead, 'req-7', failed.request), /integration-delivery-failed/)
}))

test('webhook на портал Битрикс24 отклоняется до отправки', () => withEnv({ LEAD_DELIVERY_MODE: undefined, LEAD_DELIVERY_URL: undefined }, async () => {
  const { calls, request } = fakeFetch([])
  for (const url of ['https://company.bitrix24.ru/rest/1/token', 'https://bitrix24.ru/rest/1/token']) {
    await assert.rejects(deliverLead({ mode: 'webhook', url }, lead, 'req-8', request), /Для Битрикс24 используйте отдельный режим отправки/)
  }
  assert.equal(calls.length, 0)
}))

test('окружение перекрывает режим, адрес, воронку и этап из базы', () => withEnv({ LEAD_DELIVERY_MODE: 'bitrix', LEAD_DELIVERY_URL: 'https://stage.example/rest/1/stage-token', LEAD_DELIVERY_CATEGORY: '99', LEAD_DELIVERY_STAGE: 'C99:PREPARATION' }, async () => {
  const base = { mode: 'roistat' as const, url: 'https://prod.example/rest/1/prod-token', roistatWebhookUrl: 'https://cloud.roistat.com/integration/webhook?key=prod', bitrixCategoryId: '87', bitrixStageId: 'C87:NEW' }
  const { calls, request } = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  const result = await deliverLead(base, lead, 'req-9', request)
  assert.equal(result.status, 'sent')
  assert.equal(calls[0].url, 'https://stage.example/rest/1/stage-token/crm.contact.add.json')
  assert.equal(calls[1].body.fields.CATEGORY_ID, 99)
  assert.equal(calls[1].body.fields.STAGE_ID, 'C99:PREPARATION')
  assert.equal(deliveryOverriddenByEnv(base), true)
}))

test('сбой контакта не теряет заявку: сделка создаётся с отметкой в комментарии', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined }, async () => {
  const { calls, request } = fakeFetch([() => { throw new Error('contact boom') }, () => ({ result: 22 })])
  const result = await deliverLead(settings, lead, 'req-10', request)
  assert.equal(result.status, 'sent')
  assert.equal(result.externalId, '22')
  assert.equal(result.externalContactId, undefined)
  assert.equal('CONTACT_ID' in calls[1].body.fields, false)
  assert.match(String(calls[1].body.fields.COMMENTS), /Контакт не создан в Битрикс24/)
}))

test('ответственный из LEAD_DELIVERY_ASSIGNED: переменная важнее настройки, мусор игнорируется', () => withEnv({ LEAD_DELIVERY_FORCE_TEST: undefined, LEAD_DELIVERY_MODE: undefined, LEAD_DELIVERY_URL: undefined, LEAD_DELIVERY_ASSIGNED: undefined }, async () => {
  const fromSettings = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, lead, 'req-11', fromSettings.request)
  assert.equal(fromSettings.calls[1].body.fields.ASSIGNED_BY_ID, 5)
  assert.equal(deliveryOverriddenByEnv(settings), false)

  process.env.LEAD_DELIVERY_ASSIGNED = '1'
  const fromEnv = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead(settings, lead, 'req-12', fromEnv.request)
  assert.equal(fromEnv.calls[1].body.fields.ASSIGNED_BY_ID, 1)
  assert.equal(deliveryOverriddenByEnv(settings), true)

  process.env.LEAD_DELIVERY_ASSIGNED = 'не число'
  const garbage = fakeFetch([() => ({ result: 11 }), () => ({ result: 22 })])
  await deliverLead({ ...settings, bitrixAssignedById: '7' }, lead, 'req-13', garbage.request)
  assert.equal(garbage.calls[1].body.fields.ASSIGNED_BY_ID, 7)
  assert.equal(deliveryOverriddenByEnv({ ...settings, bitrixAssignedById: '7' }), false)
}))
