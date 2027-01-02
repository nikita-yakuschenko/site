import 'server-only'
import { randomUUID } from 'node:crypto'
import type { CatalogProject } from '../lib/catalog/types'

export type CMSOperation = 'catalog' | 'catalog.readiness' | 'content' | 'stories' | 'events' | 'plans' | 'configurations' | 'exteriors' | 'interiors' | 'built' | 'next-steps' | 'page-order' | 'reactions' | 'settings.metrica' | 'settings.roistat' | 'settings.maps' | 'settings.messengers'
type Failure = 'not-configured' | 'http' | 'timeout' | 'network' | 'invalid-response' | 'budget'
type CMSRequestInit = RequestInit & { next?: { revalidate?: number | false; tags?: string[] } }
type Context = { requestId?: string; route?: string; rethrow?: (error: unknown) => void; fresh?: boolean }

export class CMSUnavailableError extends Error {
  readonly operation: CMSOperation
  readonly reason: Failure
  readonly upstreamStatus?: number

  constructor(operation: CMSOperation, reason: Failure, upstreamStatus?: number) {
    // Never include URLs, payloads, headers or the underlying fetch error.
    super('Данные сайта временно недоступны')
    this.name = 'CMSUnavailableError'
    this.operation = operation
    this.reason = reason
    this.upstreamStatus = upstreamStatus
  }
}

export function isCMSUnavailable(error: unknown): error is CMSUnavailableError {
  return error instanceof CMSUnavailableError
}

export function requestId(value?: string | null): string {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : randomUUID()
}

const publicRoutes = new Set(['/', '/about', '/catalog', '/manufacture', '/stories', '/business', '/mortgage', '/family-mortgage', '/basic-mortgage', '/it-mortgage', '/exposition', '/dealers', '/factory-open-day', '/for-sale', '/privacy', '/cookies', '/referral', '/api/ready', '/api/catalog/availability', '/api/maps-key'])

export function routeTemplate(path: string | null | undefined): string {
  const pathname = path?.split('?')[0] || ''
  if (publicRoutes.has(pathname)) return pathname
  if (pathname.startsWith('/catalog/')) return '/catalog/[slug]'
  if (pathname.startsWith('/exposition/')) return '/exposition/[slug]'
  return '/other'
}

const pageRoutePattern = /^\/[\w.\/-]{0,199}$/

/** The real pathname for logs: no query, safe path characters only, at most 200. */
export function safePageRoute(path: string | null | undefined): string | null {
  const pathname = path?.split('?')[0] || ''
  return pageRoutePattern.test(pathname) ? pathname : null
}

export function recordCMSFailure(operation: CMSOperation, reason: Failure, context: Context = {}, status?: number) {
  console.warn(JSON.stringify({ event: 'cms.request', operation, outcome: reason, status, requestId: requestId(context.requestId), route: routeTemplate(context.route), pageRoute: safePageRoute(context.route), buildId: process.env.APP_BUILD_ID || 'unknown' }))
}

const DEFAULT_CMS_CONCURRENCY = 5
const MAX_CMS_CONCURRENCY = 100

function cmsConcurrencyLimit() {
  const value = Number.parseInt(process.env.CMS_MAX_CONCURRENCY ?? '', 10)
  return Number.isFinite(value) && value > 0 ? Math.min(value, MAX_CMS_CONCURRENCY) : DEFAULT_CMS_CONCURRENCY
}

type Waiter = { resolve: (release: () => void) => void; reject: (error: unknown) => void; signal?: AbortSignal; onAbort?: () => void }
let activeCMSRequests = 0
const cmsWaiters: Waiter[] = []

function acquireCMSSlot(signal?: AbortSignal, onQueued?: () => void): Promise<() => void> {
  if (signal?.aborted) return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
  const makeRelease = () => {
    let released = false
    return () => {
      if (released) return
      released = true
      activeCMSRequests--
      while (cmsWaiters.length && activeCMSRequests < cmsConcurrencyLimit()) {
        const waiter = cmsWaiters.shift()!
        if (waiter.signal && waiter.onAbort) waiter.signal.removeEventListener('abort', waiter.onAbort)
        if (waiter.signal?.aborted) { waiter.reject(waiter.signal.reason); continue }
        activeCMSRequests++
        waiter.resolve(makeRelease())
      }
    }
  }
  if (activeCMSRequests < cmsConcurrencyLimit()) {
    activeCMSRequests++
    return Promise.resolve(makeRelease())
  }
  onQueued?.()
  return new Promise((resolve, reject) => {
    const waiter: Waiter = { resolve, reject, signal }
    if (signal) {
      waiter.onAbort = () => {
        const index = cmsWaiters.indexOf(waiter)
        if (index >= 0) cmsWaiters.splice(index, 1)
        reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
      }
      signal.addEventListener('abort', waiter.onAbort, { once: true })
    }
    cmsWaiters.push(waiter)
  })
}

function abortReason(signal: AbortSignal) {
  return signal.reason ?? new DOMException('Aborted', 'AbortError')
}

function awaitWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(abortReason(signal))
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortReason(signal))
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      value => { signal.removeEventListener('abort', onAbort); resolve(value) },
      error => { signal.removeEventListener('abort', onAbort); reject(error) },
    )
  })
}

/**
 * Every server-side CMS read goes through this FIFO gate, so a burst waits here
 * instead of overloading the single CMS process. The caller's AbortSignal keeps its
 * timeout while queued: an expired read is rejected without reaching the network.
 */
export async function fetchCMS(url: string, init: RequestInit = {}, onQueue?: (ms: number, waited: boolean) => void): Promise<Response> {
  const queuedAt = performance.now()
  let waited = false
  let release: () => void
  try {
    release = await acquireCMSSlot(init.signal ?? undefined, () => { waited = true })
  } finally {
    onQueue?.(Math.round((performance.now() - queuedAt) * 10) / 10, waited)
  }
  try {
    return await fetch(url, init)
  } finally {
    release()
  }
}

function readKey(operation: CMSOperation, url: string, init: CMSRequestInit) {
  const method = (init.method || 'GET').toUpperCase()
  if (method !== 'GET') return null
  const headers = [...new Headers(init.headers as HeadersInit).entries()].sort(([a], [b]) => a.localeCompare(b))
  return JSON.stringify([operation, method, url, headers, init.cache ?? null, init.next ?? null])
}

const inFlightReads = new Map<string, Promise<unknown>>()

export type ConfigurationOutcome = 'missing-key' | 'non-OK' | 'timeout' | 'network' | 'JSON' | 'transform' | 'empty' | 'success'

/** Closed fields only: never serialize upstream errors, headers, bodies or URLs. */
export function recordConfigurationOutcome(slug: string, id: string | undefined, outcome: ConfigurationOutcome, status: number | null, durationMs: number, inputEmpty: boolean | null, pageRoute?: string | null) {
  const buildId = process.env.APP_BUILD_ID || ''
  try {
    console[outcome === 'success' ? 'info' : 'warn'](JSON.stringify({
      event: 'cms.request', operation: 'catalog.configurations', requestId: requestId(id), route: '/catalog/[slug]', pageRoute: safePageRoute(pageRoute),
      slug: slug.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : 'unknown',
      status: status !== null && Number.isInteger(status) && status >= 100 && status <= 599 ? status : null,
      durationMs: Number.isFinite(durationMs) ? Math.round(Math.min(60000, Math.max(0, durationMs)) * 10) / 10 : 0,
      outcome, resultKind: outcome === 'success' ? 'tiers' : 'fallback-null', inputEmpty,
      buildId: /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(buildId) ? buildId : 'unknown',
    }))
  } catch { /* Telemetry must not change the resolver's return value. */ }
}

/** Timings include semaphore queue wait, fetch + JSON decoding; cachePolicy is configured policy, not an inferred HIT. */
export async function requestCMSJSON<T>(operation: CMSOperation, url: string, init: CMSRequestInit, decode: (data: unknown) => T, context: Context = {}): Promise<T> {
  const started = performance.now()
  const id = requestId(context.requestId)
  const signal = init.signal ?? undefined
  let status: number | undefined
  let outcome: 'ok' | Failure | undefined
  let queueMs = 0
  let waitedSemaphore = false
  let deduplicated = false
  try {
    // Readiness probes must reach the CMS again: joining a stuck identical read would hide every retry.
    const key = context.fresh ? null : readKey(operation, url, init)
    let shared = key ? inFlightReads.get(key) as Promise<T> | undefined : undefined
    if (shared) deduplicated = true
    else {
      shared = (async () => {
        const response = await fetchCMS(url, init, (ms, waited) => { queueMs = ms; waitedSemaphore = waited })
        status = response.status
        if (!response.ok) throw new CMSUnavailableError(operation, 'http', status)
        let data: unknown
        try { data = await response.json() } catch { throw new CMSUnavailableError(operation, 'invalid-response', status) }
        let decoded: T
        try { decoded = decode(data) } catch { throw new CMSUnavailableError(operation, 'invalid-response', status) }
        return decoded
      })()
      if (key) {
        inFlightReads.set(key, shared)
        shared.finally(() => { if (inFlightReads.get(key) === shared) inFlightReads.delete(key) }).catch(() => {})
      }
    }
    const decoded = await (deduplicated ? awaitWithSignal(shared, signal) : shared)
    outcome = 'ok'
    return decoded
  } catch (error) {
    // Preserve Next request-time/prerender/navigation control flow.
    context.rethrow?.(error)
    const reason = error instanceof CMSUnavailableError ? error.reason
      : error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'timeout' : 'network'
    outcome = reason
    throw error instanceof CMSUnavailableError ? error : new CMSUnavailableError(operation, reason, status)
  } finally {
    const durationMs = Math.round((performance.now() - started) * 10) / 10
    if (outcome && (outcome !== 'ok' || durationMs >= 500 || waitedSemaphore || process.env.CMS_REQUEST_LOGS === 'all')) {
      console[outcome === 'ok' ? 'info' : 'warn'](JSON.stringify({
        event: 'cms.request', operation, requestId: id, route: routeTemplate(context.route), pageRoute: safePageRoute(context.route),
        outcome, status, durationMs, queueMs, waitedSemaphore, deduplicated,
        buildId: process.env.APP_BUILD_ID || 'unknown',
        cachePolicy: init.cache === 'no-store' ? 'no-store' : init.next?.revalidate ?? 'default',
      }))
    }
  }
}

export function decodeObject(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid CMS response')
  return data as Record<string, unknown>
}

/** Check the fields used by the shell/provider before treating an HTTP 200 as valid data. */
export function decodeCatalog(data: unknown): CatalogProject[] {
  const items = decodeObject(data).items
  if (!Array.isArray(items) || !items.every(item => {
    if (!item || typeof item !== 'object') return false
    return ['id', 'slug', 'name', 'href', 'imageUrl', 'technology', 'series'].every(key => typeof item[key] === 'string')
      && ['areaValue', 'floorsValue'].every(key => typeof item[key] === 'number' && Number.isFinite(item[key]))
      && ['about', 'exteriors', 'interiors', 'floorPlans', 'options'].every(key => Array.isArray(item[key]))
      && (item.priceAmount === null || typeof item.priceAmount === 'number' && Number.isFinite(item.priceAmount))
      && (item.readyHome === undefined || item.readyHome !== null && typeof item.readyHome === 'object' && typeof item.readyHome.salePrice === 'number')
  })) throw new Error('Invalid catalog response')
  return items as CatalogProject[]
}
