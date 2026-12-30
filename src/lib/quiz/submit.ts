import { trackMetricaFormSuccess } from '../metrica-form-goals'
import { readRegionCode } from '../regions'
import { uuid } from '../uuid'
import type { QuizDelivery } from './response'

/** Ответ квиза: ключ вопроса и значение выбранного варианта. */
export type QuizAnswerBody = { key: string; value: string }

export type QuizResponseBody = {
  quiz: string
  answers: QuizAnswerBody[]
  contact?: { name: string; phone: string }
  page?: string
  durationMs?: number
}

export type QuizReceipt = { ok: true; stored: boolean; delivery: QuizDelivery }

/** Ключ попытки хранится вместе со снимком тела, чтобы повтор шёл с тем же requestId. */
export type QuizAttempt = { current: { identity: string; requestId: string } | null }

/**
 * Отправка ответов квиза.
 *
 * `requestId` создаётся при первом нажатии и меняется только вместе с
 * ответами, контактами или страницей: повтор после 502/503/обрыва идёт с тем
 * же ключом, а `durationMs` на ключ не влияет. Поле отправляется всегда.
 */
export async function submitQuizResponse(
  body: QuizResponseBody,
  attempt: QuizAttempt,
  request: typeof fetch = fetch,
): Promise<QuizReceipt> {
  const identity = JSON.stringify({
    quiz: body.quiz,
    answers: body.answers,
    contact: body.contact ?? null,
    page: body.page ?? '',
  })
  if (attempt.current?.identity !== identity) attempt.current = { identity, requestId: uuid() }
  const requestId = attempt.current.requestId
  const response = await request('/api/quiz-response', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, requestId, region: readRegionCode() }),
    signal: AbortSignal.timeout(20_000),
  })
  const receipt = await response.json().catch(() => null) as QuizReceipt | null
  if (!response.ok || receipt?.ok !== true) throw new Error(`quiz-response-${response.status}`)
  // Цель Метрики — только после подтверждённой заявки, тем же ключом, что
  // `submitLead`: квиз раньше не отправлял её вовсе. `formId` совпадает с
  // полем заявки в CMS (`quizLeadPayload`), без карты целей такие формы
  // попадают в `lead_other` вместе с общей `lead_success`.
  if (receipt.stored) trackMetricaFormSuccess(requestId, `quiz:${body.quiz}`)
  return receipt
}
