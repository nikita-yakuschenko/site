import { z } from 'zod'
import type { Attribution } from '../lead-attribution'
import { SITE } from '../site'
import { resolveQuizResult } from './score'
import type { PublicQuiz } from './types'

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const phonePattern = /^[+\d][\d\s()-]{8,}$/

/**
 * Ответ квиза с сайта.
 *
 * Клиент присылает только адрес квиза, выбранные значения и контакты.
 * Вопросы, подписи вариантов и результат сервер берёт из опубликованного
 * квиза в CMS — браузеру эти данные доверять нельзя. Тело проверяется
 * по размеру и форме, а итоговая заявка ещё раз проходит общую схему
 * `leadInputSchema` перед отправкой в CMS.
 */
export const quizResponseSchema = z.object({
  quiz: z.string().trim().min(1).max(80).regex(slugPattern),
  answers: z.array(z.object({
    key: z.string().trim().min(1).max(80),
    value: z.string().trim().min(1).max(200),
  })).max(20).default([]),
  contact: z.object({
    name: z.string().trim().max(120).default(''),
    phone: z.string().trim().min(10).max(32).regex(phonePattern),
  }).optional(),
  page: z.string().trim().max(500).optional(),
  region: z.enum(['nn', 'msk']).optional(),
  durationMs: z.number().int().min(0).max(2 * 60 * 60 * 1000).optional(),
  requestId: z.string().uuid().optional(),
}).refine(value => !value.contact || value.contact.name.length >= 2, { path: ['contact', 'name'], message: 'Укажите имя' })

export type QuizResponse = z.infer<typeof quizResponseSchema>

/** Ответ, сверенный с опубликованным квизом: подписи уже серверные. */
export type QuizAnswer = { key: string; title: string; value: string; label: string }

/**
 * Сверка ответов с вопросами и вариантами квиза.
 *
 * Неизвестные ключи вопросов и значения вариантов отбрасываются, повторный
 * ответ на тот же вопрос заменяет предыдущий. Порядок — как в квизе, а не
 * как в запросе: подписи и результат всегда берутся из CMS.
 */
export function validQuizAnswers(quiz: Pick<PublicQuiz, 'questions'>, answers: QuizResponse['answers']): QuizAnswer[] {
  const picked = new Map(answers.map(answer => [answer.key, answer.value]))
  return quiz.questions.flatMap(question => {
    const value = picked.get(question.key)
    if (typeof value !== 'string' || !Array.isArray(question.options)) return []
    const option = question.options.find(item => item.value === value)
    return option ? [{ key: question.key, title: question.title, value: option.value, label: option.label }] : []
  })
}

export type QuizDelivery = 'none' | 'queued' | 'sent' | 'failed'

/**
 * Состояние передачи заявки из ответа CMS.
 *
 * CMS сохраняет заявку и ставит передачу в очередь — `queued`; когда наружу
 * ничего не уходит, CMS отвечает `none`. Неизвестное значение считаем
 * очередью: заявка сохранена, а подтверждения передачи ещё нет.
 */
export function deliveryFromReceipt(value: unknown): QuizDelivery {
  return value === 'none' || value === 'sent' || value === 'failed' ? value : 'queued'
}

function pagePath(input: QuizResponse, sourceUrl: string | undefined) {
  if (input.page?.startsWith('/')) return input.page.slice(0, 500)
  try { return sourceUrl ? new URL(sourceUrl).pathname.slice(0, 500) : undefined } catch { return undefined }
}

/**
 * Заявка по серверному пересчёту квиза.
 *
 * `answers` уже сверены с CMS, поэтому подписи вопросов и вариантов, текст
 * результата и кнопка берутся из опубликованного квиза. Клиентский результат
 * в заявку не попадает.
 */
export function quizLeadPayload(input: QuizResponse, quiz: PublicQuiz, answers: QuizAnswer[], attribution: Attribution & { roistatVisit?: string }, sourceUrl: string | undefined) {
  const contact = input.contact!
  const result = resolveQuizResult(quiz, Object.fromEntries(answers.map(answer => [answer.key, answer.value])))
  const lines = [`Квиз «${quiz.title}»: ${result.title}`]
  for (const answer of answers) lines.push(`${answer.title}: ${answer.label}`)
  return {
    requestId: input.requestId,
    siteId: SITE.id,
    formId: `quiz:${quiz.slug}`,
    name: contact.name,
    phone: contact.phone,
    consent: true as const,
    sourceUrl,
    sourcePath: pagePath(input, sourceUrl),
    message: lines.join('\n').slice(0, 5000),
    meta: {
      ...attribution,
      quiz: quiz.slug,
      ...(input.region ? { region: input.region } : {}),
      quizTitle: quiz.title,
      quizResult: result.title,
      quizResultText: result.text,
      answers,
      formHeading: `Квиз «${quiz.title}»`,
      ...(result.cta ? { quizCta: result.cta } : {}),
      ...(input.durationMs !== undefined ? { durationMs: input.durationMs } : {}),
    },
  }
}
