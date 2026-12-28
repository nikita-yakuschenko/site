import assert from 'node:assert/strict'
import test from 'node:test'
import type { Payload } from 'payload'
import { QUIZ_COPY, QUIZ_DELIVERY_COPY } from '../../src/lib/quiz/copy'
import { MODULAR_QUIZ } from '../../src/lib/quiz/modular-quiz'
import { ensureQuizzes } from '../src/seed/ensure-site-structure'

type Call = { collection: string; id?: number; data: Record<string, unknown> }

function quizDoc(overrides: { heading?: unknown; managerText?: unknown } = {}) {
  return {
    id: 7,
    slug: MODULAR_QUIZ.slug,
    intro: { heading: overrides.heading ?? QUIZ_COPY.title, text: QUIZ_COPY.lead },
    contact: { heading: QUIZ_COPY.contacts.title, text: QUIZ_COPY.contacts.message },
    manager: { name: QUIZ_COPY.manager.name, role: QUIZ_COPY.manager.role, text: overrides.managerText ?? QUIZ_COPY.contacts.message },
    final: { title: QUIZ_DELIVERY_COPY.queued.title, text: QUIZ_DELIVERY_COPY.queued.body, cta: { label: 'Перейти к проектам', href: '/catalog' } },
    questions: [],
  }
}

async function run(quiz: Record<string, unknown>, block: Record<string, unknown> | null = null) {
  const calls: Call[] = []
  const payload = {
    find: async ({ collection }: { collection: string }) => ({ docs: collection === 'quizzes' ? [quiz] : block ? [block] : [] }),
    update: async (args: Call) => { calls.push(args); return args.data },
  } as unknown as Payload
  await ensureQuizzes(payload)
  return calls
}

test('legacy heading with a line break and legacy manager text are replaced once', async () => {
  const legacy = quizDoc({ heading: 'Получите расчет стоимости\nвашего дома', managerText: 'Спасибо, подберу варианты проектов и рассчитаю стоимость.' })
  const calls = await run(legacy)
  const patch = calls.find(call => call.collection === 'quizzes')?.data as { intro: { heading: string }; manager: { text: string } }
  assert.equal(patch.intro.heading, QUIZ_COPY.title)
  assert.equal(patch.manager.text, QUIZ_COPY.contacts.message)

  const again = await run({ ...legacy, ...patch })
  assert.deepEqual(again, [])
})

test('every known legacy heading variant is replaced', async () => {
  for (const heading of [
    'Получите расчет стоимости\nвашего дома',
    'Получите расчет стоимости вашего дома',
    'Получите расчет стоимости строительства вашего дома',
    'Получите расчет стоимости\u00A0вашего  дома',
  ]) {
    const calls = await run(quizDoc({ heading }))
    const patch = calls.find(call => call.collection === 'quizzes')?.data as { intro: { heading: string } }
    assert.equal(patch.intro.heading, QUIZ_COPY.title, heading)
  }
})

test('heading and manager text edited by the owner stay untouched', async () => {
  const calls = await run(quizDoc({ heading: 'Считаем смету вместе с вами', managerText: 'Отвечу на вопросы по проекту.' }))
  assert.equal(calls.filter(call => call.collection === 'quizzes').length, 0)
})

test('block heading part follows the same rule', async () => {
  const block = (text: string) => ({
    id: 31,
    key: 'quiz',
    defaults: {},
    parts: [
      { key: 'quiz.heading', title: 'Заголовок', text },
      { key: 'quiz.submitLabel', title: 'Кнопка отправки', text: QUIZ_COPY.submitLabel },
      { key: 'quiz.quiz', title: 'Квиз', quiz: 7 },
    ],
  })

  const legacy = await run(quizDoc(), block('Получите расчет стоимости\nвашего дома'))
  const updated = legacy.find(call => call.collection === 'blocks')?.data.parts as { key: string; text: string }[]
  assert.equal(updated[0].text, QUIZ_COPY.title)

  const custom = await run(quizDoc(), block('Наш расчёт под ключ'))
  assert.equal(custom.filter(call => call.collection === 'blocks').length, 0)
})

test('empty block heading does not hide an owner heading from the quiz record', async () => {
  const customQuiz = quizDoc({ heading: 'Считаем смету вместе с вами' })
  const emptyPart = {
    id: 31,
    key: 'quiz',
    defaults: {},
    parts: [
      { key: 'quiz.heading', title: 'Заголовок', text: '' },
      { key: 'quiz.submitLabel', title: 'Кнопка отправки', text: QUIZ_COPY.submitLabel },
      { key: 'quiz.quiz', title: 'Квиз', quiz: 7 },
    ],
  }
  const calls = await run(customQuiz, emptyPart)
  assert.equal(calls.filter(call => call.collection === 'blocks').length, 0)
})
