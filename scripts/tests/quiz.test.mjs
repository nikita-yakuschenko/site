import test from 'node:test'
import assert from 'node:assert/strict'
import { quizModel } from '../../src/lib/quiz/model.ts'
import { MODULAR_QUIZ } from '../../src/lib/quiz/modular-quiz.ts'
import { quizLeadPayload, quizResponseSchema, validQuizAnswers } from '../../src/lib/quiz/response.ts'
import { submitQuizResponse } from '../../src/lib/quiz/submit.ts'
import { bindMetricaFormGoals } from '../../src/lib/metrica-form-goals.ts'

const validQuiz = {
  slug: 'modulnye-doma',
  questions: [
    {
      key: 'term',
      title: 'Когда планируете начать строительство?',
      message: 'Помогу выбрать технологию.',
      options: [{ label: 'В ближайшие 1–3 месяца', value: '1-3' }, { label: 'В течение года', value: '' }],
    },
    {
      key: 'area',
      title: 'Какая площадь ближе?',
      message: '',
      options: [{ label: 'До 80 м²' }],
    },
  ],
  contact: { mode: 'never' },
}

test('quiz model drops empty or broken quizzes instead of rendering a blank card', () => {
  for (const value of [null, undefined, {}, { slug: '' }, { slug: 'q', questions: [] }]) {
    assert.equal(quizModel(value), null)
  }
  // Вопрос без вариантов — тоже неполный квиз.
  assert.equal(quizModel({ ...validQuiz, questions: [{ ...validQuiz.questions[0], options: [] }] }), null)
  assert.equal(quizModel({ ...validQuiz, questions: [{ ...validQuiz.questions[0], title: '  ' }] }), null)
})

test('quiz model keeps option labels and values apart and defaults contact mode', () => {
  const model = quizModel(validQuiz)
  assert.equal(model.slug, 'modulnye-doma')
  assert.equal(model.contactMode, 'never')
  // Пустое значение варианта — это подпись: сервер сверяет именно её.
  assert.deepEqual(model.questions[0].options, [
    { label: 'В ближайшие 1–3 месяца', value: '1-3' },
    { label: 'В течение года', value: 'В течение года' },
  ])
  assert.deepEqual(model.questions[1].options, [{ label: 'До 80 м²', value: 'До 80 м²' }])
  // Неизвестный режим контактов ведёт себя как рабочий экран контактов.
  assert.equal(quizModel({ ...validQuiz, contact: { mode: 'unknown' } }).contactMode, 'onResult')
  assert.equal(quizModel({ ...validQuiz, contact: undefined }).contactMode, 'onResult')
})

test('quiz model carries the manager and final screen copy', () => {
  const model = quizModel({
    ...validQuiz,
    manager: { name: 'Дмитрий', role: 'Менеджер', text: 'Подберу проекты.' },
    final: { title: 'Заявка принята', text: 'Свяжемся с вами.', cta: { label: 'К проектам', href: '/catalog' } },
  })
  assert.deepEqual(model.manager, { name: 'Дмитрий', role: 'Менеджер', text: 'Подберу проекты.' })
  assert.deepEqual(model.final, { title: 'Заявка принята', text: 'Свяжемся с вами.', cta: { label: 'К проектам', href: '/catalog' } })
  assert.deepEqual(quizModel(validQuiz).manager, { name: '', role: '', text: '' })
  assert.equal(quizModel(validQuiz).final.cta, null)
})

test('fallback modular quiz from code is renderable when the CMS is unavailable', () => {
  const model = quizModel(MODULAR_QUIZ)
  assert.equal(model.slug, 'modulnye-doma')
  assert.equal(model.contactMode, 'onResult')
  assert.equal(model.questions.length, 4)
  // Без валидного вопроса блок не нарисует карточку: проверяем весь набор.
  assert.ok(model.questions.every(question => question.title && question.options.length))
})

function recorder(response = { ok: true, stored: true, delivery: 'queued' }) {
  const calls = []
  const request = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) })
    return { ok: true, status: 200, json: async () => response }
  }
  return { calls, request }
}

const body = {
  quiz: 'modulnye-doma',
  answers: [{ key: 'term', value: '1-3' }],
  contact: { name: 'Иван', phone: '+79990000000' },
  page: '/quiz/modular',
}

test('quiz submission keeps one request id across retries and changes it with the answers', async () => {
  const attempt = { current: null }
  const { calls, request } = recorder()

  const receipt = await submitQuizResponse({ ...body, durationMs: 1000 }, attempt, request)
  assert.deepEqual(receipt, { ok: true, stored: true, delivery: 'queued' })
  assert.equal(calls[0].url, '/api/quiz-response')
  const first = calls[0].body.requestId
  assert.match(first, /^[0-9a-f-]{36}$/)
  // Регион определяется на клиенте, как у остальных форм: без window — нижний.
  assert.equal(calls[0].body.region, 'nn')

  // Повтор после 502/503 или обрыва: тот же ответ, другой durationMs.
  await submitQuizResponse({ ...body, durationMs: 9000 }, attempt, request)
  assert.equal(calls[1].body.requestId, first)

  // Другие ответы, контакты или страница — новая попытка.
  await submitQuizResponse({ ...body, answers: [{ key: 'term', value: 'year' }] }, attempt, request)
  assert.notEqual(calls[2].body.requestId, first)
  await submitQuizResponse({ ...body, page: '/quiz/modular?from=mail' }, attempt, request)
  assert.notEqual(calls[3].body.requestId, calls[2].body.requestId)
})

test('quiz submission always sends the request id, even without contacts', async () => {
  const attempt = { current: null }
  const { calls, request } = recorder({ ok: true, stored: false, delivery: 'none' })
  const { contact: _contact, ...noContact } = body

  const receipt = await submitQuizResponse(noContact, attempt, request)
  assert.deepEqual(receipt, { ok: true, stored: false, delivery: 'none' })
  assert.match(calls[0].body.requestId, /^[0-9a-f-]{36}$/)
  assert.equal('contact' in calls[0].body, false)
})

test('stored quiz lead sends the same metrica goals as other forms, once per lead', async () => {
  const goals = []
  // Отдельный пустой приёмник сбрасывает цели, накопленные прошлыми тестами.
  bindMetricaFormGoals(() => {})
  bindMetricaFormGoals((event, params) => goals.push({ event, params }))
  const attempt = { current: null }
  const { request } = recorder()

  await submitQuizResponse(body, attempt, request)
  assert.deepEqual(goals, [
    { event: 'lead_success', params: { form_id: 'quiz:modulnye-doma' } },
    { event: 'lead_other', params: { form_id: 'quiz:modulnye-doma' } },
  ])

  // Повтор того же ID сохранённой заявки событий не добавляет.
  await submitQuizResponse({ ...body, durationMs: 5000 }, attempt, request)
  assert.equal(goals.length, 2)

  // Без контактов заявка не создаётся — и цели не отправляются.
  const noContact = recorder({ ok: true, stored: false, delivery: 'none' })
  const { contact: _contact, ...withoutContact } = body
  await submitQuizResponse(withoutContact, { current: null }, noContact.request)
  assert.equal(goals.length, 2)
})

test('quiz lead carries the page region like other forms, and rejects unknown regions', () => {
  const answers = validQuizAnswers(MODULAR_QUIZ, [
    { key: 'term', value: 'year' },
    { key: 'area', value: 'middle' },
  ])
  const msk = quizResponseSchema.parse({ ...body, region: 'msk' })
  const payload = quizLeadPayload(msk, MODULAR_QUIZ, answers, {}, 'https://avgst.ru/quiz/modular')
  assert.equal(payload.meta.region, 'msk')
  assert.equal(payload.formId, 'quiz:modulnye-doma')
  assert.equal(payload.meta.answers.length, 2)

  // Без региона мета его не выдумывает: заявка останется без префикса.
  const withoutRegion = quizResponseSchema.parse(body)
  assert.equal('region' in quizLeadPayload(withoutRegion, MODULAR_QUIZ, answers, {}, undefined).meta, false)
  assert.equal(quizResponseSchema.safeParse({ ...body, region: 'spb' }).success, false)
})

test('failed quiz submission throws and a retry reuses the attempt', async () => {
  const attempt = { current: null }
  const failing = async (_url, init) => {
    attempt.lastBody = JSON.parse(init.body)
    return { ok: false, status: 502, json: async () => ({ error: 'delivery-failed' }) }
  }
  await assert.rejects(() => submitQuizResponse(body, attempt, failing), /quiz-response-502/)
  const failedId = attempt.lastBody.requestId

  const { calls, request } = recorder()
  await submitQuizResponse(body, attempt, request)
  assert.equal(calls[0].body.requestId, failedId)
})
