import { NextResponse } from 'next/server'
import { leadInputSchema } from '../../../lib/leads'
import { leadAttribution } from '../../../lib/lead-attribution'
import { readPublicQuiz } from '../../../lib/quiz/feed'
import { deliveryFromReceipt, quizLeadPayload, quizResponseSchema, validQuizAnswers } from '../../../lib/quiz/response'
import { requirePublicRequestLimit, requestFailure } from '../../../lib/request-limits'
import { readJsonLimited } from '../../../lib/request-security'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

function absoluteUrl(value: string | null) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href.slice(0, 2000) : undefined
  } catch { return undefined }
}

/**
 * Приём ответа квиза.
 *
 * Браузер присылает только адрес квиза, выбранные значения и контакты.
 * Вопросы, подписи и результат пересчитываются по опубликованному квизу из
 * CMS, поэтому подмена результата на клиенте в заявку не попадает. Контактный
 * экран может быть выключен (`contact.mode = never`) — тогда контактов в теле
 * нет, заявка не создаётся, а ответ говорит `stored: false`. С контактами
 * заявка уходит в CMS тем же путём, что и паспорт проекта:
 * `lead-submissions/submit` с ключом сайта и согласием, выставленным на
 * сервере. Дальнейшую передачу в CRM решает режим `lead-delivery` в CMS;
 * здесь наружу ничего не отправляется. Ограничение частоты — общее для
 * заявок (`lead`).
 */
export async function POST(request: Request) {
  let rateLimit: Awaited<ReturnType<typeof requirePublicRequestLimit>>
  try { rateLimit = await requirePublicRequestLimit(request, 'lead') } catch (error) { return requestFailure(error) }

  let body: unknown
  try { body = await readJsonLimited(request, 16384) } catch (error) { return requestFailure(error) }
  const parsed = quizResponseSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400, headers: noStore })
  const input = parsed.data

  const key = process.env.CMS_SITE_API_KEY
  if (!key) return NextResponse.json({ error: 'integration-not-configured' }, { status: 503, headers: noStore })
  const feed = await readPublicQuiz(input.quiz, key)
  if ('error' in feed) return feed.error === 'not-found'
    ? NextResponse.json({ error: 'quiz-not-found' }, { status: 404, headers: noStore })
    : NextResponse.json({ error: 'quiz-unavailable' }, { status: 502, headers: noStore })

  const answers = validQuizAnswers(feed.quiz, input.answers)
  if (!answers.length) return NextResponse.json({ error: 'invalid-input' }, { status: 400, headers: noStore })
  if (!input.contact) return NextResponse.json({ ok: true, stored: false, delivery: 'none' }, { headers: noStore })

  const sourceUrl = absoluteUrl(request.headers.get('referer'))
  const payload = quizLeadPayload(input, feed.quiz, answers, leadAttribution(sourceUrl, request.headers.get('cookie') || ''), sourceUrl)
  if (rateLimit === 'unchecked') Object.assign(payload.meta, { rateLimitUnchecked: true })
  const lead = leadInputSchema.safeParse(payload)
  if (!lead.success) return NextResponse.json({ error: 'invalid-input' }, { status: 400, headers: noStore })

  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  try {
    const response = await fetch(origin + '/api/lead-submissions/submit', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(lead.data),
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    })
    if (!response.ok) return NextResponse.json({ error: 'delivery-failed' }, { status: response.status === 503 ? 503 : 502, headers: noStore })
    const receipt = await response.json() as { accepted?: boolean; delivery?: unknown }
    if (receipt.accepted !== true) return NextResponse.json({ error: 'delivery-failed' }, { status: 502, headers: noStore })
    // CMS сохраняет заявку и ставит передачу в очередь; `sent`/`failed` придут только
    // от синхронной передачи. Наружу отсюда ничего не уходит — только ответ CMS.
    return NextResponse.json({ ok: true, stored: true, delivery: deliveryFromReceipt(receipt.delivery) }, { headers: noStore })
  } catch {
    return NextResponse.json({ error: 'delivery-unavailable' }, { status: 502, headers: noStore })
  }
}
