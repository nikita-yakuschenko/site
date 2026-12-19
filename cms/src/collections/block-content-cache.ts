// Готовый ответ blocks/content держится в памяти процесса CMS и сбрасывается тегом blocks.
// Общий ответ (блоки с contentBinding:"react" без scope) кэшируется один раз на все маршруты,
// блоки со scope — отдельным ключом на свой маршрут: на все страницы приходится 4 ключа.
// Сброс локальный, поэтому остальным репликам он рассылается через NOTIFY: после правки
// ни одна реплика не должна отдавать старый ответ. TTL нет — иначе редкие обращения
// (около 1000 на 1000 документов) промахивались бы почти всегда.
const MAX_BYTES = 64 * 1024 * 1024
const SUMMARY_MS = 5 * 60 * 1000
const LISTEN_CHANNEL = 'cms_blocks_content'
const RETRY_MS = 5000

export type BlockContentValue = { body: string; scopes?: string[] }
export type BlockContentRead = {
  key: string
  body: string
  scopes?: string[]
  bytes: number
  hit: boolean
  buildMs?: number
}

type Entry = { value: BlockContentValue; bytes: number }

interface NotifyClient {
  query(sql: string): Promise<unknown>
  on(event: 'notification', listener: (message: { channel: string }) => void): unknown
  on(event: 'error' | 'end', listener: () => void): unknown
  release(destroy?: boolean): void
}
interface NotifyPool {
  connect(): Promise<NotifyClient>
  query(sql: string): Promise<unknown>
}

let pool: NotifyPool | null = null
let listener: NotifyClient | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let warnedListen = false

const entries = new Map<string, Entry>()
const building = new Map<string, Promise<{ value: BlockContentValue; buildMs: number }>>()
let totalBytes = 0
let generation = 0
let hits = 0
let misses = 0
let evictions = 0
let sinceUtc = new Date().toISOString()
let lastSummaryAt = Date.now()

function dropEntries() {
  generation++
  entries.clear()
  building.clear()
  totalBytes = 0
  hits = 0
  misses = 0
  evictions = 0
  sinceUtc = new Date().toISOString()
}

// Сброс синхронный: запрос, пришедший после тега blocks, обязан прочитать свежие блоки.
// NOTIFY уходит другим репликам, у которых своя копия кэша.
export function clearBlockContentCache() {
  dropEntries()
  if (!pool) return
  void pool.query(`NOTIFY ${LISTEN_CHANNEL}`).catch(() => {})
}

export function startBlockContentCacheInvalidation(database: NotifyPool) {
  pool = database
  void listen()
}

async function listen() {
  if (!pool || listener) return
  let client: NotifyClient | null = null
  try {
    const next = await pool.connect()
    client = next
    next.on('notification', message => {
      if (message.channel === LISTEN_CHANNEL) dropEntries()
    })
    const drop = () => {
      if (listener === next) listener = null
      next.release(true)
      scheduleListen()
    }
    next.on('error', drop)
    next.on('end', drop)
    await next.query(`LISTEN ${LISTEN_CHANNEL}`)
    listener = next
  } catch {
    client?.release(true)
    if (!warnedListen) console.warn('[cms] Не удалось подписаться на сброс кэша blocks: соседние реплики могут отдавать старый ответ')
    warnedListen = true
    scheduleListen()
  }
}

function scheduleListen() {
  if (retryTimer) return
  retryTimer = setTimeout(() => {
    retryTimer = null
    void listen()
  }, RETRY_MS)
  retryTimer.unref?.()
}

function touch(key: string, entry: Entry) {
  // Порядок вставки — очередь вытеснения: свежее обращение переносит ключ в конец.
  entries.delete(key)
  entries.set(key, entry)
}

function store(key: string, value: BlockContentValue, bytes: number) {
  // Одна запись больше потолка не должна выбивать из кэша всё остальное.
  if (bytes > MAX_BYTES) return
  const existing = entries.get(key)
  if (existing) {
    totalBytes -= existing.bytes
    entries.delete(key)
  }
  while (totalBytes + bytes > MAX_BYTES && entries.size) {
    const oldest = entries.keys().next().value
    if (oldest === undefined) break
    const victim = entries.get(oldest)
    entries.delete(oldest)
    if (victim) totalBytes -= victim.bytes
    evictions++
  }
  entries.set(key, { value, bytes })
  totalBytes += bytes
}

export async function readBlockContent(key: string, build: () => Promise<BlockContentValue>): Promise<BlockContentRead> {
  const entry = entries.get(key)
  if (entry) {
    touch(key, entry)
    hits++
    return { key, ...entry.value, bytes: entry.bytes, hit: true }
  }
  const running = building.get(key)
  if (running) {
    // Одновременные промахи по одному ключу ждут одну сборку.
    misses++
    const built = await running
    return { key, ...built.value, bytes: byteLength(built.value.body), hit: false, buildMs: built.buildMs }
  }
  misses++
  const startedGeneration = generation
  const startedAt = performance.now()
  const request = (async () => {
    const value = await build()
    return { value, buildMs: Math.round(performance.now() - startedAt) }
  })()
  building.set(key, request)
  try {
    const built = await request
    // Пока шла сборка, блоки могли сохранить: такой ответ уже устарел.
    if (startedGeneration === generation) store(key, built.value, byteLength(built.value.body))
    return { key, ...built.value, bytes: byteLength(built.value.body), hit: false, buildMs: built.buildMs }
  } finally {
    if (building.get(key) === request) building.delete(key)
  }
}

function byteLength(body: string) {
  return Buffer.byteLength(body)
}

export type BlockContentAccess = {
  key: string
  hit: boolean
  bytes: number
  buildMs?: number
  durMs: number
}

// Строка на каждое обращение к кэшу и сводка раз в пять минут — только под CMS_CACHE_LOG=brief.
// queueMs нет: в обработчике кэша нет семафора или очереди, ожидание считать не из чего.
// durMs — всё обращение от входа в обработчик до ответа, buildMs — только промах.
export function logBlockContentCacheAccess(access: BlockContentAccess) {
  if (process.env.CMS_CACHE_LOG !== 'brief') return
  console.log(JSON.stringify({
    event: 'cms.cache', app: 'cms', tag: 'blocks',
    hit: access.hit, key: access.key, bytes: access.bytes, durMs: access.durMs,
    ...(access.hit || access.buildMs === undefined ? {} : { buildMs: access.buildMs }),
  }))
  if (Date.now() - lastSummaryAt >= SUMMARY_MS) logBlockContentCacheSummary()
}

// Единственное место, где считаются счётчики сводки: hits/misses/evictions — с последнего сброса.
export function logBlockContentCacheSummary() {
  if (process.env.CMS_CACHE_LOG !== 'brief') return
  lastSummaryAt = Date.now()
  console.log(JSON.stringify({
    event: 'cms.cache', app: 'cms', tag: 'blocks', summary: true,
    sizeBytes: totalBytes, keys: entries.size, hits, misses, evictions, sinceUtc,
  }))
}
