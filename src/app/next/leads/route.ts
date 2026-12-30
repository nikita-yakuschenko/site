import { requirePublicRequestLimit, requestFailure, type RequestLimitState } from '../../../lib/request-limits'
import { readJsonLimited } from '../../../lib/request-security'
import { NextResponse } from 'next/server'
import { leadInputSchema } from '../../../lib/leads'
import { leadAttribution } from '../../../lib/lead-attribution'
import { regionFromSiteHost } from '../../../lib/region-traffic'
import { activeMetricaCounterId } from '../../../lib/yandex'
import { verifySmartCaptcha } from '../../../server/smartcaptcha'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  let rateLimit: RequestLimitState
  try { rateLimit = await requirePublicRequestLimit(request, 'lead') } catch (error) { return requestFailure(error) }
  let input
  try { input = leadInputSchema.safeParse(await readJsonLimited(request)) } catch (error) { return requestFailure(error) }
  if (!input.success || !input.data.formId || !input.data.captchaToken) return NextResponse.json({ error: 'invalid-input' }, { status: 400 })
  const captcha = await verifySmartCaptcha(input.data.captchaToken, request)
  if (captcha === 'not-configured') {
    console.error('[smartcaptcha] server secret is not configured')
    return NextResponse.json({ error: 'captcha-not-configured' }, { status: 503 })
  }
  if (captcha !== 'verified') return NextResponse.json({ error: 'captcha-failed' }, { status: 403 })
  const { captchaToken: _captchaToken, ...lead } = input.data
  if (!lead.sourceUrl) lead.sourceUrl = request.headers.get('referer')?.slice(0, 2000) || undefined
  lead.meta = { ...lead.meta, ...leadAttribution(lead.sourceUrl, request.headers.get('cookie') || '') }
  // Заявка запоминает, в какой счётчик Метрики писать офлайн-конверсию: по ней сделку в офисе свяжут с рекламой.
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || request.headers.get('host')
  const counterId = await activeMetricaCounterId(regionFromSiteHost(host))
  if (counterId > 0) lead.meta = { ...lead.meta, metricaCounterId: String(counterId) }
  if (rateLimit === 'unchecked') lead.meta = { ...lead.meta, rateLimitUnchecked: true }
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return NextResponse.json({ error: 'integration-not-configured' }, { status: 503 })
  try {
    const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
    const response = await fetch(origin + '/api/lead-submissions/submit', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(lead), signal: AbortSignal.timeout(15000), cache: 'no-store' })
    if (!response.ok) return NextResponse.json({ error: 'delivery-failed' }, { status: response.status === 503 ? 503 : 502 })
    return NextResponse.json(await response.json(), { headers: { 'Cache-Control': 'no-store' } })
  } catch { return NextResponse.json({ error: 'delivery-unavailable' }, { status: 502 }) }
}
