import assert from 'node:assert/strict'
import test from 'node:test'
import type { PayloadRequest } from 'payload'
import { quizzesFeedEndpoint } from '../src/collections/quizzes-feed-endpoint'
import { leadTitle } from '../src/config/lead-title'
import { leadInputSchema } from '../../src/lib/leads'
import { deliveryFromReceipt, quizLeadPayload, quizResponseSchema } from '../../src/lib/quiz/response'
import { resolveQuizResult, scoreQuiz } from '../../src/lib/quiz/score'
import type { PublicQuiz } from '../../src/lib/quiz/types'

const key = 'quiz-feed-test-key-not-a-secret-1234567890'

const quizDoc = {
  slug: 'modular',
  title: 'Модульные дома',
  intro: { heading: 'Подберём дом', text: 'Ответьте на четыре вопроса.' },
  questions: [{
    key: 'payment',
    title: 'Как приобретаете?',
    message: 'Поможем с программой.',
    options: [
      { label: 'Свои средства', value: 'cash', tags: ['cash'], weight: '2' },
      { label: 'В ипотеку', value: 'mortgage', tags: ['mortgage'], weight: 2 },
      { label: 'Без значения', tags: [], weight: null },
      { label: '', value: 'broken' },
    ],
  }],
  result: {
    rules: [{ tags: ['mortgage'], minScore: 2, title: 'Ипотека', text: 'Посчитаем платёж.', cta: { label: 'Смотреть', href: '/catalog?series=modular' }, priority: 30 }],
    fallback: { title: 'Подберём', text: 'Менеджер предложит проекты.', cta: { label: '', href: '' } },
  },
  contact: { mode: 'nonsense', heading: 'Контакты', text: 'Пришлём варианты.' },
  analytics: { goal: 'quiz_modular_lead' },
}

function request(docs: unknown[], url = `https://cms.test/api/quizzes/feed?slug=modular`, headers: HeadersInit = { authorization: `Bearer ${key}` }) {
  return {
    headers: new Headers(headers),
    url,
    payload: {
      find: async () => ({ docs }),
    },
  } as unknown as PayloadRequest
}

test('the public quiz feed normalizes options, tags and the contact mode', async t => {
  const original = process.env.CMS_SITE_API_KEY
  process.env.CMS_SITE_API_KEY = key
  t.after(() => { if (original === undefined) delete process.env.CMS_SITE_API_KEY; else process.env.CMS_SITE_API_KEY = original })
  const response = await quizzesFeedEndpoint.handler(request([quizDoc]))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const { quiz } = await response.json() as { quiz: PublicQuiz }
  assert.equal(quiz.slug, 'modular')
  assert.equal(quiz.contact.mode, 'onResult')
  assert.deepEqual(quiz.questions[0].options.map(option => option.value), ['cash', 'mortgage', 'Без значения'])
  assert.equal(quiz.questions[0].options[0].weight, 2)
  assert.equal(quiz.questions[0].options[2].weight, 1)
  assert.equal(quiz.questions[0].allowBack, true)
  assert.equal(quiz.result.rules[0].priority, 30)
  assert.equal(quiz.result.fallback.cta, null)
})

test('the feed reads only a published quiz with this slug', async t => {
  const original = process.env.CMS_SITE_API_KEY
  process.env.CMS_SITE_API_KEY = key
  t.after(() => { if (original === undefined) delete process.env.CMS_SITE_API_KEY; else process.env.CMS_SITE_API_KEY = original })
  let where: unknown
  const req = { headers: new Headers({ authorization: `Bearer ${key}` }), url: 'https://cms.test/api/quizzes/feed?slug=modular', payload: { find: async (query: { where: unknown }) => { where = query.where; return { docs: [quizDoc] } } } } as never
  await quizzesFeedEndpoint.handler(req)
  assert.deepEqual(where, { and: [{ slug: { equals: 'modular' } }, { _status: { equals: 'published' } }] })
})

test('the feed rejects bad and unpublished slugs and closed requests', async t => {
  const original = process.env.CMS_SITE_API_KEY
  process.env.CMS_SITE_API_KEY = key
  t.after(() => { if (original === undefined) delete process.env.CMS_SITE_API_KEY; else process.env.CMS_SITE_API_KEY = original })
  assert.equal((await quizzesFeedEndpoint.handler(request([quizDoc], 'https://cms.test/api/quizzes/feed'))).status, 400)
  assert.equal((await quizzesFeedEndpoint.handler(request([quizDoc], 'https://cms.test/api/quizzes/feed?slug=Bad_Slug'))).status, 400)
  assert.equal((await quizzesFeedEndpoint.handler(request([], 'https://cms.test/api/quizzes/feed?slug=missing'))).status, 404)
  assert.equal((await quizzesFeedEndpoint.handler(request([quizDoc], undefined, {}))).status, 401)
})

const quiz: Pick<PublicQuiz, 'questions' | 'result'> = {
  questions: [
    { key: 'area', title: 'Площадь', message: '', allowBack: true, options: [
      { label: 'Маленькая', value: 'compact', tags: ['compact'], weight: 1 },
      { label: 'Большая', value: 'large', tags: ['large'], weight: 3 },
    ] },
    { key: 'payment', title: 'Оплата', message: '', allowBack: true, options: [
      { label: 'Ипотека', value: 'mortgage', tags: ['mortgage'], weight: 2 },
      { label: 'Свои', value: 'cash', tags: ['cash'], weight: 2 },
    ] },
  ],
  result: {
    rules: [
      { tags: ['mortgage'], minScore: 2, title: 'Ипотека', text: 'Платёж', cta: null, priority: 30 },
      { tags: ['large'], minScore: 3, title: 'Большой дом', text: 'Просторно', cta: null, priority: 10 },
      { tags: [], minScore: 1, title: 'Любой ответ', text: 'Общий балл', cta: null, priority: 0 },
    ],
    fallback: { title: 'Запасной', text: 'Менеджер поможет', cta: null },
  },
}

test('scoring adds option weights to the total and to each tag', () => {
  assert.deepEqual(scoreQuiz(quiz, { area: 'large', payment: 'mortgage' }), { total: 5, byTag: { large: 3, mortgage: 2 } })
  assert.deepEqual(scoreQuiz(quiz, { area: 'unknown' }), { total: 0, byTag: {} })
})

test('the higher-priority matching rule wins and the fallback covers silence', () => {
  assert.equal(resolveQuizResult(quiz, { area: 'large', payment: 'mortgage' }).title, 'Ипотека')
  assert.equal(resolveQuizResult(quiz, { area: 'compact', payment: 'cash' }).title, 'Любой ответ')
  assert.equal(resolveQuizResult(quiz, { area: 'large', payment: 'cash' }).title, 'Большой дом')
  const none = resolveQuizResult(quiz, {})
  assert.equal(none.title, 'Запасной')
  assert.equal(none.rule, null)
})

const responseBody = {
  quiz: 'modular',
  quizTitle: 'Модульные дома',
  answers: [
    { key: 'area', title: 'Какая площадь ближе?', value: 'large', label: 'Больше 120 м²' },
    { key: 'payment', title: 'Как приобретаете?', value: 'mortgage', label: 'В ипотеку' },
  ],
  result: { title: 'Посчитаем ипотеку', text: 'Подберём проекты.', cta: { label: 'Смотреть', href: '/catalog?series=modular' } },
  contact: { name: 'Иван', phone: '+7 (999) 123-45-67' },
  page: '/modular',
  durationMs: 45000,
}

test('the response contract requires a name for contacts and bounds the payload', () => {
  assert.equal(quizResponseSchema.safeParse(responseBody).success, true)
  assert.equal(quizResponseSchema.safeParse({ ...responseBody, contact: { name: 'И', phone: '+79991234567' } }).success, false)
  assert.equal(quizResponseSchema.safeParse({ ...responseBody, contact: { name: 'Иван', phone: '12' } }).success, false)
  assert.equal(quizResponseSchema.safeParse({ ...responseBody, answers: Array.from({ length: 21 }, () => responseBody.answers[0]) }).success, false)
  assert.equal(quizResponseSchema.safeParse({ ...responseBody, quiz: 'Bad Slug' }).success, false)
  assert.equal(quizResponseSchema.safeParse({ ...responseBody, contact: undefined }).success, true)
})

test('a quiz lead keeps the shared lead contract and a readable deal title', () => {
  const parsed = quizResponseSchema.parse(responseBody)
  const payload = quizLeadPayload(parsed, { utm_source: 'vk' }, 'https://avgst.ru/modular')
  const lead = leadInputSchema.safeParse(payload)
  assert.equal(lead.success, true)
  assert.equal(payload.formId, 'quiz:modular')
  assert.equal(payload.consent, true)
  assert.equal(payload.sourcePath, '/modular')
  assert.equal(payload.meta.answers.length, 2)
  assert.equal(payload.meta.quizResult, 'Посчитаем ипотеку')
  assert.match(payload.message, /Какая площадь ближе\?: Больше 120 м²/)
  assert.equal(leadTitle(payload as never), 'Новая заявка с сайта: Квиз - Модульные дома - Посчитаем ипотеку')
})

test('without contacts no lead is built', () => {
  assert.deepEqual(quizResponseSchema.safeParse({ ...responseBody, contact: undefined }).data?.contact, undefined)
})

test('the delivery state is reported honestly and never invented', () => {
  assert.equal(deliveryFromReceipt('none'), 'none')
  assert.equal(deliveryFromReceipt('queued'), 'queued')
  assert.equal(deliveryFromReceipt('sent'), 'sent')
  assert.equal(deliveryFromReceipt('failed'), 'failed')
  assert.equal(deliveryFromReceipt(undefined), 'queued')
  assert.equal(deliveryFromReceipt('unknown'), 'queued')
})
