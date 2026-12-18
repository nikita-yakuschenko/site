import { clearBlockContentCache } from '../collections/block-content-cache'

// Окно склейки: импорт прайса или сохранение с несколькими хуками дают один POST вместо десятков.
const WINDOW_MS = 500

let warnedMissingConfig = false
let pending = new Set<string>()
let flushTimer: ReturnType<typeof setTimeout> | null = null

function send(url: string, secret: string, tags: string[]) {
  void fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
    body: JSON.stringify({ tags }),
    signal: AbortSignal.timeout(2000),
  }).then(response => {
    if (!response.ok) console.warn(`[cms] Сайт не принял устаревшие теги ${tags.join(', ')}: статус ${response.status}`)
  }).catch(error => {
    console.warn(`[cms] Не удалось сообщить сайту об устаревших тегах ${tags.join(', ')}: ${error instanceof Error ? error.name : 'Error'}`)
  })
}

// Сайт держит ISR-кэш по тегам. Сохранение не ждёт сайт: ошибка доставки только пишется в лог.
export function notifySiteRevalidate(tags: string[]) {
  // blocks/content отвечает из кэша этого процесса, поэтому тег blocks сначала сбрасывает его
  // и рассылает сброс остальным репликам, и только потом уходит сайту: страница, пересобранная
  // по тегу, обязана получить уже свежий ответ.
  if (tags.includes('blocks')) clearBlockContentCache()
  const url = process.env.CMS_REVALIDATE_URL
  const secret = process.env.CMS_REVALIDATE_SECRET
  if (!url || !secret) {
    if (!warnedMissingConfig) console.warn('[cms] CMS_REVALIDATE_URL или CMS_REVALIDATE_SECRET не заданы — сайт не узнает об устаревших тегах')
    warnedMissingConfig = true
    return
  }
  for (const tag of tags) pending.add(tag)
  if (flushTimer) return
  flushTimer = setTimeout(() => {
    flushTimer = null
    const batch = [...pending].sort()
    pending = new Set()
    send(url, secret, batch)
  }, WINDOW_MS)
  flushTimer.unref?.()
}
