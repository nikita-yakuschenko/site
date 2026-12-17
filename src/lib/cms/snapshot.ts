import 'server-only'
import { cache } from 'react'
import { isCMSUnavailable, recordCMSFailure, routeTemplate, type CMSOperation } from '../../server/cms-request'

export type SnapshotReason = 'budget' | 'timeout' | 'network' | 'non-OK' | 'stale'
export type RecalledSnapshot<T> = { data: T; ageMs: number; expired: boolean }

type Entry = { data: unknown; storedAt: number; bytes: number }

// 1024 entries: a project card takes ~9 keys, so the store covers 1024 / 9 ~ 113
// cards (55 on production). At the measured 8 418 bytes per entry that is ~8.6 MB,
// well under the 48 MB byte limit below. Callers, tests and logs use this export.
export const SNAPSHOT_MAX_ENTRIES = 1024
// 48 MB: the largest measured entry is 271 KB (all blocks of /privacy). The site
// container runs without a memory limit (Memory=0, MemorySwap=0), the host has
// 7423 MB with 5468 MB available, and the site RSS is 158 MB, so RSS plus a full
// 48 MB snapshot stays near 206 MB. The stand catalog is 4.8 KB for 2 projects,
// ~90 KB for 38 production projects. If a real entry exceeds a quarter of this
// value (12 MB), raise the byte limit, not the entry count.
const DEFAULT_MAX_BYTES = 48 * 1024 * 1024
const DEFAULT_STALE_MAX_MS = 60 * 60 * 1000
const MIN_MAX_BYTES = 4 * 1024 * 1024
const MAX_MAX_BYTES = 128 * 1024 * 1024
const MIN_STALE_MS = 60 * 1000
const MAX_STALE_MS = 24 * 60 * 60 * 1000
const EVICTION_LOG_INTERVAL_MS = 60 * 1000
const EVICTION_LOG_DELAY_MS = 1000
// One huge entry (the whole catalog) may be larger than the shared byte limit.
const OVERSIZED_FACTOR = 4

const store = new Map<string, Entry>()
let storedBytes = 0
let evictedTotal = 0
let evictedPending = 0
let evictionLoggedAt = 0
let evictionTimer: ReturnType<typeof setTimeout> | undefined
let warnedMaxBytes: string | undefined
let warnedStale: string | undefined
const largeEntryWarnedAt = new Map<string, number>()

function warnOncePerMinute(key: string, message: string) {
  const now = Date.now()
  const previous = largeEntryWarnedAt.get(key)
  if (previous !== undefined && now - previous < EVICTION_LOG_INTERVAL_MS) return
  largeEntryWarnedAt.set(key, now)
  console.warn(message)
}

function envInt(name: string, raw: string | undefined, fallback: number, min: number, max: number, warned: string | undefined): number | string | undefined {
  if (raw === undefined) return fallback
  const value = Number(raw)
  if (raw.trim() !== '' && Number.isInteger(value) && value >= min && value <= max) return value
  if (raw !== warned) console.warn(`${name}=${raw} is invalid, expected ${min}..${max}; using ${fallback}`)
  return raw
}

function maxBytes(): number {
  const parsed = envInt('CMS_SNAPSHOT_MAX_BYTES', process.env.CMS_SNAPSHOT_MAX_BYTES, DEFAULT_MAX_BYTES, MIN_MAX_BYTES, MAX_MAX_BYTES, warnedMaxBytes)
  if (typeof parsed === 'number') return parsed
  warnedMaxBytes = parsed
  return DEFAULT_MAX_BYTES
}

function staleMaxMs(): number {
  const parsed = envInt('CMS_CATALOG_STALE_MAX_MS', process.env.CMS_CATALOG_STALE_MAX_MS, DEFAULT_STALE_MAX_MS, MIN_STALE_MS, MAX_STALE_MS, warnedStale)
  if (typeof parsed === 'number') return parsed
  warnedStale = parsed
  return DEFAULT_STALE_MAX_MS
}

function keyOf(operation: CMSOperation, scope: string) {
  return `${operation}:${scope}`
}

function bytesOf(value: unknown): number {
  try { return Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8') } catch { return 0 }
}

function noteEviction() {
  evictedTotal += 1
  evictedPending += 1
  scheduleEvictionLog()
}

function scheduleEvictionLog() {
  if (evictionTimer) return
  const wait = evictionLoggedAt
    ? Math.max(EVICTION_LOG_DELAY_MS, evictionLoggedAt + EVICTION_LOG_INTERVAL_MS - Date.now())
    : EVICTION_LOG_DELAY_MS
  evictionTimer = setTimeout(flushEvictionLog, wait)
  // Logging must never keep the process alive.
  ;(evictionTimer as unknown as { unref?: () => void }).unref?.()
}

function flushEvictionLog() {
  evictionTimer = undefined
  if (!evictedPending) return
  const evicted = evictedPending
  evictedPending = 0
  evictionLoggedAt = Date.now()
  // No keys or payloads: the count is enough to trace churn.
  console.info(JSON.stringify({ event: 'cms.snapshot', evicted, entries: store.size, bytes: storedBytes }))
}

function drop(key: string) {
  const entry = store.get(key)
  if (!entry) return
  store.delete(key)
  storedBytes -= entry.bytes
  noteEviction()
}

/** A successful decoded read kept for the process lifetime, so a failed read never turns into emptiness. */
export function rememberSnapshot<T>(operation: CMSOperation, scope: string, data: T): T {
  if (data === null || data === undefined) return data
  const key = keyOf(operation, scope)
  const bytes = bytesOf(data)
  const limit = maxBytes()
  const previous = store.get(key)

  if (bytes > limit * OVERSIZED_FACTOR) {
    // Misconfiguration, not data: keep what is already stored untouched.
    warnOncePerMinute(key, `cms.snapshot ${key} is ${bytes} bytes, over ${OVERSIZED_FACTOR}x the ${limit} byte limit; not stored`)
    return data
  }

  if (bytes > limit) {
    // One huge entry must not evict itself and leave the cache empty.
    for (const other of [...store.keys()]) drop(other)
    store.set(key, { data, storedAt: Date.now(), bytes })
    storedBytes += bytes
    warnOncePerMinute(key, `cms.snapshot ${key} is ${bytes} bytes, over the ${limit} byte limit; stored alone`)
    return data
  }

  if (previous) {
    store.delete(key)
    storedBytes -= previous.bytes
  }
  store.set(key, { data, storedAt: Date.now(), bytes })
  storedBytes += bytes
  while (store.size > SNAPSHOT_MAX_ENTRIES || storedBytes > limit) {
    const oldest = store.keys().next().value
    if (oldest === undefined) break
    drop(oldest)
  }
  return data
}

/** Last known value for a key: the whole value until its lifetime ends, prices included. */
export function recallSnapshot<T>(operation: CMSOperation, scope: string): RecalledSnapshot<T> | undefined {
  const key = keyOf(operation, scope)
  const entry = store.get(key)
  if (!entry) return undefined
  // Touch: reading refreshes recency, so hot pages survive eviction.
  store.delete(key)
  store.set(key, entry)
  const ageMs = Math.max(0, Date.now() - entry.storedAt)
  return { data: entry.data as T, ageMs, expired: ageMs > staleMaxMs() }
}

export function snapshotStoreSize() {
  return { entries: store.size, bytes: storedBytes, evicted: evictedTotal }
}

/** Process state only: a restart starts empty, and tests use this to simulate one. */
export function resetSnapshotStore() {
  store.clear()
  storedBytes = 0
  evictedTotal = 0
  evictedPending = 0
  evictionLoggedAt = 0
  warnedMaxBytes = undefined
  warnedStale = undefined
  largeEntryWarnedAt.clear()
  reportedByRequest.clear()
  if (evictionTimer) clearTimeout(evictionTimer)
  evictionTimer = undefined
}

async function currentRoute(): Promise<string | undefined> {
  try {
    // Loaded lazily: snapshots are also exercised outside a Next request in tests.
    const { headers } = await import('next/headers')
    return (await headers()).get('x-cms-page-route') || undefined
  } catch {
    return undefined
  }
}

async function requestIdOf(): Promise<string | undefined> {
  try {
    const { headers } = await import('next/headers')
    return (await headers()).get('x-avgst-request-id') || undefined
  } catch {
    return undefined
  }
}

function reasonOf(error: unknown): SnapshotReason {
  if (isCMSUnavailable(error)) {
    if (error.reason === 'budget') return 'budget'
    if (error.reason === 'timeout') return 'timeout'
    if (error.reason === 'network') return 'network'
    return 'non-OK'
  }
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return 'timeout'
  return 'network'
}

/** Only read failures are degraded; navigation, redirect and dynamic-usage errors propagate. */
function isReadFailure(error: unknown) {
  if (isCMSUnavailable(error)) return true
  return error instanceof Error && ['TimeoutError', 'AbortError', 'TypeError', 'SyntaxError'].includes(error.name)
}

async function logFallback(operation: CMSOperation, reason: SnapshotReason, ageMs: number) {
  console.warn(JSON.stringify({
    event: 'cms.fallback',
    operation,
    route: routeTemplate(await currentRoute()),
    reason,
    ageMs: Math.max(0, Math.round(ageMs)),
  }))
}

async function recordBudgetFailure(operation: CMSOperation) {
  recordCMSFailure(operation, 'budget', { route: await currentRoute() })
}

/** The page-level path where the read itself failed and no snapshot existed. */
const reportedInRender = cache(() => new Set<string>())
// Metadata and the page body of one request run as separate render passes.
const reportedByRequest = new Set<string>()
export async function reportCMSFallback(operation: CMSOperation, scope: string, error: unknown) {
  if (!isReadFailure(error)) return
  const key = keyOf(operation, scope)
  const id = await requestIdOf()
  if (id) {
    const dedupe = `${id}:${key}`
    if (reportedByRequest.has(dedupe)) return
    reportedByRequest.add(dedupe)
    // Bounded: a request id matters only while its request is alive.
    if (reportedByRequest.size > 1000) reportedByRequest.clear()
  } else {
    let reported: Set<string>
    try { reported = reportedInRender() } catch { reported = new Set() }
    if (reported.has(key)) return
    reported.add(key)
  }
  await logFallback(operation, reasonOf(error), 0)
}

/**
 * One rule for every CMS read: a failed read returns the last known decoded value
 * while its lifetime lasts. Without a saved value the caller's fallback runs; without
 * a fallback the read fails honestly instead of returning emptiness.
 */
export async function readSnapshot<T>(operation: CMSOperation, scope: string, read: () => Promise<T>): Promise<T>
export async function readSnapshot<T>(operation: CMSOperation, scope: string, read: () => Promise<T>, fallback: () => T): Promise<T>
export async function readSnapshot<T>(operation: CMSOperation, scope: string, read: () => Promise<T>, fallback: () => T | null): Promise<T | null>
export async function readSnapshot<T>(operation: CMSOperation, scope: string, read: () => Promise<T>, fallback?: () => T | null): Promise<T | null> {
  try {
    return rememberSnapshot(operation, scope, await read())
  } catch (error) {
    if (!isReadFailure(error)) throw error
    const saved = await recallFailed<T>(operation, scope, error)
    if (!saved) {
      if (!fallback) throw error
      return fallback()
    }
    return saved.data
  }
}

/** Recall for a failed read and write its single `cms.fallback` line. */
export async function recallFailed<T>(operation: CMSOperation, scope: string, error: unknown): Promise<RecalledSnapshot<T> | undefined> {
  const reason = reasonOf(error)
  if (reason === 'budget') await recordBudgetFailure(operation)
  const saved = recallSnapshot<T>(operation, scope)
  if (!saved) return undefined
  if (saved.expired) {
    // Past its lifetime the snapshot is not served at all: same honest degradation
    // as a dead CMS, with the age visible in the log.
    await logFallback(operation, 'stale', saved.ageMs)
    return undefined
  }
  await logFallback(operation, reason, saved.ageMs)
  return saved
}
