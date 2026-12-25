import { createHmac, timingSafeEqual } from 'node:crypto'

// Ссылка на сохранённый черновик подписывается секретом CMS: без подписи
// маршрут черновика не открывается, а сама ссылка живёт ограниченное время.
// Секрет общий для CMS и сайта, поэтому сайт проверяет подпись сам.
export const DRAFT_PREVIEW_PATH = '/preview/draft'
export const DRAFT_TOKEN_HEADER = 'x-cms-draft-token'
export const DRAFT_PREVIEW_TTL_MS = 30 * 60 * 1000

const MAX_ROUTE_LENGTH = 200
const MAX_TOKEN_LENGTH = 2000
const TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/

export type DraftPreviewTarget = { route: string; exp: number }
export type DraftPreviewOptions = { env?: NodeJS.ProcessEnv; now?: number }

/** Отдельный секрет для ссылок черновика; без него берётся уже общий ключ сайта. */
export function draftPreviewSecret(env: NodeJS.ProcessEnv = process.env): string {
  return env.CMS_PREVIEW_SECRET || env.CMS_SITE_API_KEY || ''
}

/** Только локальный путь без параметров: иначе ссылка превратится в открытый редирект. */
export function draftPreviewRoute(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (value !== '/' && !value.startsWith('/')) return null
  if (value.startsWith('//')) return null
  if (value.length > MAX_ROUTE_LENGTH || /[\s?#\\]/.test(value)) return null
  if (value === DRAFT_PREVIEW_PATH) return null
  return value
}

function encodePayload(value: string) {
  return Buffer.from(value, 'utf8').toString('base64url')
}

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

export function createDraftPreviewToken(route: string, options: DraftPreviewOptions & { ttlMs?: number } = {}): string | null {
  const target = draftPreviewRoute(route)
  const secret = draftPreviewSecret(options.env)
  if (!target || !secret) return null
  const ttlMs = Number.isFinite(options.ttlMs) && (options.ttlMs ?? 0) > 0 ? options.ttlMs! : DRAFT_PREVIEW_TTL_MS
  const exp = Math.floor((options.now ?? Date.now()) / 1000) + Math.floor(ttlMs / 1000)
  const payload = encodePayload(JSON.stringify({ route: target, exp }))
  return `${payload}.${sign(payload, secret)}`
}

/** Маршрут из подписанной ссылки или null: подпись, срок и вид пути проверяются вместе. */
export function readDraftPreviewToken(token: string | null | undefined, options: DraftPreviewOptions = {}): DraftPreviewTarget | null {
  if (!token || token.length > MAX_TOKEN_LENGTH || !TOKEN_PATTERN.test(token)) return null
  const secret = draftPreviewSecret(options.env)
  if (!secret) return null
  const [payload, mac] = token.split('.')
  if (!payload || !mac) return null
  const expected = Buffer.from(sign(payload, secret), 'utf8')
  const supplied = Buffer.from(mac, 'utf8')
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null
  let parsed: unknown
  try { parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) } catch { return null }
  if (!parsed || typeof parsed !== 'object') return null
  const { route, exp } = parsed as { route?: unknown; exp?: unknown }
  const target = draftPreviewRoute(route)
  if (!target || typeof exp !== 'number' || !Number.isInteger(exp)) return null
  if (exp * 1000 <= (options.now ?? Date.now())) return null
  return { route: target, exp }
}
