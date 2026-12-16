import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { RequestLimitError } from './request-security'
export const requestPolicies = {
  lead: { limit: 5, windowMs: 600000 },
  views: { limit: 60, windowMs: 60000 },
  reactions: { limit: 30, windowMs: 60000 },
  consent: { limit: 20, windowMs: 60000 },
  webhook: { limit: 120, windowMs: 60000 },
  staff: { limit: 120, windowMs: 60000 },
} as const
export type RequestScope = keyof typeof requestPolicies
export function clientIP(request: { headers: Headers }): string {
  // Traefik appends the connecting address. Never trust a client-supplied first hop.
  const forwarded = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || ''
  return isIP(forwarded) ? forwarded : 'unknown'
}
export function requestIdentity(request: { headers: Headers }, secret: string): string {
  return createHmac('sha256', secret).update(clientIP(request)).digest('hex')
}
export type RequestLimitState = 'checked' | 'unchecked'
export async function requirePublicRequestLimit(request: Request, scope: RequestScope, send: typeof fetch = fetch): Promise<RequestLimitState> {
  const key = process.env.CMS_SITE_API_KEY
  // Заявка дороже окна проверки: без лимитера lead принимается непроверенным, остальные области закрыты.
  const unavailable = (reason: string): RequestLimitState => {
    if (scope !== 'lead') throw new RequestLimitError(503, 'rate-limit-unavailable')
    console.warn(`[rate-limit] ${scope} unchecked: ${reason} at ${new Date().toISOString()}`)
    return 'unchecked'
  }
  if (!key) return unavailable('no-key')
  try {
    const response = await send(`${process.env.CMS_PUBLIC_URL || 'https://cms.avgst.ru'}/api/request-limits/check`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, identity: requestIdentity(request, key) }), signal: AbortSignal.timeout(5000), cache: 'no-store',
    })
    if (response.status === 429) throw new RequestLimitError(429, 'too-many-attempts')
    if (!response.ok) return unavailable(`status=${response.status}`)
    return 'checked'
  } catch (error) {
    if (error instanceof RequestLimitError) throw error
    return unavailable(error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network')
  }
}
export function requestFailure(error: unknown): Response {
  const known = error instanceof RequestLimitError
  return Response.json({ error: known ? error.code : 'invalid-input' }, { status: known ? error.status : 400, headers: { 'Cache-Control': 'no-store', ...(known && error.status === 429 ? { 'Retry-After': '60' } : {}) } })
}
