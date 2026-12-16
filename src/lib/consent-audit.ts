import { randomUUID } from 'node:crypto'
import { appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { CONSENT_VERSION, type ConsentAction } from '../consent/types'
import { clientIP, requestIdentity } from './request-limits'

export type ConsentAuditBody = {
  consentVersion?: string
  functional?: boolean
  analytics?: boolean
  marketing?: boolean
  pageUrl?: string
}

export type ConsentAuditEvent = {
  id: string
  consentVersion: string
  createdAt: string
  action: ConsentAction
  necessary: true
  functional: boolean
  analytics: boolean
  marketing: boolean
  pageUrl: string
  ipHash?: string
  userAgent?: string
}

/**
 * IP не хранится в открытом виде: тот же HMAC, что и в лимитах запросов.
 * User-Agent остаётся как есть — он нужен для разбора обращений и не
 * идентифицирует человека так же однозначно, как адрес.
 */
export function consentAuditEvent(request: Request, body: ConsentAuditBody, action: ConsentAction, secret: string): ConsentAuditEvent {
  const event: ConsentAuditEvent = {
    id: randomUUID(),
    consentVersion: body.consentVersion || CONSENT_VERSION,
    createdAt: new Date().toISOString(),
    action,
    necessary: true,
    functional: Boolean(body.functional),
    analytics: Boolean(body.analytics),
    marketing: Boolean(body.marketing),
    pageUrl: String(body.pageUrl || '').slice(0, 2000),
    userAgent: request.headers.get('user-agent')?.slice(0, 500) || undefined,
  }
  const address = clientIP(request)
  if (address !== 'unknown') event.ipHash = requestIdentity(request, secret)
  return event
}

export async function appendConsentAuditEvent(event: ConsentAuditEvent, directory = join(process.cwd(), 'data')) {
  await mkdir(directory, { recursive: true })
  await appendFile(join(directory, 'cookie-consent-events.jsonl'), `${JSON.stringify(event)}\n`, 'utf8')
}
