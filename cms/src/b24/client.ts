import type { Payload } from 'payload'
import { seal, unseal } from '../automation/crypto'
import { bitrixCall, portalDomain } from '../messengers/bitrix-connector'

// Токены приложения Битрикс24 живут в БД одной записью и запечатаны ключом PAYLOAD_SECRET:
// в коде, git и логах их нет.
const authKey = 'app'
// Токен живёт час; продлеваем за 10 минут до истечения, чтобы медленный ответ не сорвал вызов.
const refreshAheadMs = 10 * 60 * 1000

type TokenPair = { accessToken: string, refreshToken: string, expiresAt: number }

function setting(name: 'B24_CLIENT_ID' | 'B24_CLIENT_SECRET') {
  const value = process.env[name] || ''
  if (!value) throw new Error(`Не задано окружение ${name}`)
  return value
}

export function b24Configured() {
  return Boolean(process.env.B24_CLIENT_ID && process.env.B24_CLIENT_SECRET)
}

async function requestToken(params: Record<string, string>): Promise<TokenPair> {
  const response = await fetch('https://oauth.bitrix.info/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20000),
    redirect: 'error',
  })
  const body = await response.json() as { access_token?: string, refresh_token?: string, expires_in?: number, error?: string, error_description?: string }
  if (!response.ok || body.error || !body.access_token) {
    throw new Error(`Битрикс24 не выдал токен: ${body.error || body.error_description || response.status}`)
  }
  return { accessToken: body.access_token, refreshToken: body.refresh_token || '', expiresAt: Date.now() + Number(body.expires_in || 3600) * 1000 }
}

export function exchangeCode(code: string) {
  return requestToken({ grant_type: 'authorization_code', client_id: setting('B24_CLIENT_ID'), client_secret: setting('B24_CLIENT_SECRET'), code })
}

async function stored(payload: Payload) {
  const found = await payload.find({ collection: 'b24-auth', where: { key: { equals: authKey } }, limit: 1, depth: 0, overrideAccess: true })
  const doc = found.docs[0]
  if (!doc) return null
  return { id: doc.id, accessToken: unseal(doc.accessToken), refreshToken: unseal(doc.refreshToken), expiresAt: doc.expiresAt ? new Date(doc.expiresAt).getTime() : 0 }
}

export async function saveTokens(payload: Payload, tokens: TokenPair) {
  const data = {
    key: authKey,
    accessToken: seal(tokens.accessToken),
    refreshToken: tokens.refreshToken ? seal(tokens.refreshToken) : null,
    expiresAt: new Date(tokens.expiresAt).toISOString(),
  }
  const current = await stored(payload)
  if (current) await payload.update({ collection: 'b24-auth', id: current.id, data, overrideAccess: true })
  else await payload.create({ collection: 'b24-auth', data, overrideAccess: true })
}

// Один refresh на процесс: параллельные вызовы ждут один и тот же запрос.
// shortcut: при нескольких репликах CMS одновременный refresh может отозвать токен у соседа, блокировка в БД — когда реплик станет больше одной.
let refreshing: Promise<string> | null = null

function refresh(payload: Payload, saved: { refreshToken: string }) {
  refreshing ??= (async () => {
    const tokens = await requestToken({ grant_type: 'refresh_token', client_id: setting('B24_CLIENT_ID'), client_secret: setting('B24_CLIENT_SECRET'), refresh_token: saved.refreshToken })
    await saveTokens(payload, { ...tokens, refreshToken: tokens.refreshToken || saved.refreshToken })
    return tokens.accessToken
  })().finally(() => { refreshing = null })
  return refreshing
}

export async function accessToken(payload: Payload, force = false) {
  const saved = await stored(payload)
  if (!saved?.accessToken) throw new Error('Нет токенов Битрикс24: откройте /api/b24/oauth с кодом приложения')
  if (!force && saved.expiresAt - Date.now() > refreshAheadMs) return saved.accessToken
  if (!saved.refreshToken) throw new Error('Нет refresh_token Битрикс24: повторите установку приложения')
  return refresh(payload, saved)
}

export async function b24Call<T>(payload: Payload, method: string, params: Record<string, unknown> = {}): Promise<T> {
  try {
    return await bitrixCall<T>(portalDomain, await accessToken(payload), method, params)
  } catch (error) {
    // Битрикс может отозвать токен раньше срока: одна принудительная замена.
    if (!/expired|invalid_token|NO_AUTH_FOUND/i.test(error instanceof Error ? error.message : '')) throw error
    return bitrixCall<T>(portalDomain, await accessToken(payload, true), method, params)
  }
}
