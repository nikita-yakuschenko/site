import { z } from 'zod'
import type { Attribution } from '../lead-attribution'
import { SITE } from '../site'

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const phonePattern = /^[+\d][\d\s()-]{8,}$/

/**
 * Ответ квиза с сайта.
 *
 * Вопросы и результат приходят подписями — серверу не нужно перечитывать квиз,
 * чтобы сохранить заявку. Тело проверяется по размеру и форме, а итоговая
 * заявка ещё раз проходит общую схему `leadInputSchema` перед отправкой в CMS.
 */
export const quizResponseSchema = z.object({
  quiz: z.string().trim().min(1).max(80).regex(slugPattern),
  quizTitle: z.string().trim().max(200).default(''),
  answers: z.array(z.object({
    key: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(300),
    value: z.string().trim().min(1).max(200),
    label: z.string().trim().min(1).max(300),
  })).max(20).default([]),
  result: z.object({
    title: z.string().trim().min(1).max(300),
    text: z.string().trim().max(2000).default(''),
    cta: z.object({ label: z.string().trim().max(100), href: z.string().trim().max(500) }).nullable().optional(),
  }),
  contact: z.object({
    name: z.string().trim().max(120).default(''),
    phone: z.string().trim().min(10).max(32).regex(phonePattern),
  }).optional(),
  page: z.string().trim().max(500).optional(),
  durationMs: z.number().int().min(0).max(2 * 60 * 60 * 1000).optional(),
  requestId: z.string().uuid().optional(),
}).refine(value => !value.contact || value.contact.name.length >= 2, { path: ['contact', 'name'], message: 'Укажите имя' })

export type QuizDelivery = 'none' | 'queued' | 'sent' | 'failed'

/**
 * Состояние передачи заявки из ответа CMS.
 *
 * CMS ставит передачу в очередь после сохранения и отвечает `queued`;
 * в тестовом режиме наружу не уходит ничего (`none`). Неизвестное значение
 * считаем очередью: заявка сохранена, а подтверждения передачи ещё нет.
 */
export function deliveryFromReceipt(value: unknown): QuizDelivery {
  return value === 'none' || value === 'sent' || value === 'failed' ? value : 'queued'
}

export type QuizResponse = z.infer<typeof quizResponseSchema>

function pagePath(input: QuizResponse, sourceUrl: string | undefined) {
  if (input.page?.startsWith('/')) return input.page.slice(0, 500)
  try { return sourceUrl ? new URL(sourceUrl).pathname.slice(0, 500) : undefined } catch { return undefined }
}

export function quizMessage(input: QuizResponse) {
  const lines = [`Квиз «${input.quizTitle || input.quiz}»: ${input.result.title}`]
  for (const answer of input.answers) lines.push(`${answer.title}: ${answer.label}`)
  return lines.join('\n').slice(0, 5000)
}

export function quizLeadPayload(input: QuizResponse, attribution: Attribution & { roistatVisit?: string }, sourceUrl: string | undefined) {
  const contact = input.contact!
  const formTitle = input.quizTitle || input.quiz
  return {
    requestId: input.requestId,
    siteId: SITE.id,
    formId: `quiz:${input.quiz}`,
    name: contact.name,
    phone: contact.phone,
    consent: true as const,
    sourceUrl,
    sourcePath: pagePath(input, sourceUrl),
    message: quizMessage(input),
    meta: {
      ...attribution,
      quiz: input.quiz,
      quizTitle: formTitle,
      quizResult: input.result.title,
      quizResultText: input.result.text,
      quizCta: input.result.cta ?? undefined,
      answers: input.answers.map(answer => ({ key: answer.key, title: answer.title, value: answer.value, label: answer.label })),
      durationMs: input.durationMs,
      formHeading: `Квиз «${formTitle}»`,
    },
  }
}
