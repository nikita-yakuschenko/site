// Готовый ответ blocks/content одинаков для всех документов маршрута, а сайт спрашивает
// его на каждый документ. У CMS несколько реплик с одной базой, поэтому запись чистит кэш
// только своего процесса: TTL ограничивает расхождение остальных реплик пятью секундами.
const TTL_MS = 5000
const MAX_ENTRIES = 200

let generation = 0
const entries = new Map<string, { body: string; expiresAt: number }>()
const building = new Map<string, Promise<string>>()

export function clearBlockContentCache() {
  generation++
  entries.clear()
}

export function cachedBlockContent(key: string, build: () => Promise<string>) {
  const entry = entries.get(key)
  if (entry && entry.expiresAt > Date.now()) return Promise.resolve(entry.body)
  const running = building.get(key)
  if (running) return running
  const startedAt = generation
  const request = build().then(body => {
    // Пока запрос шёл, блоки могли сохранить: такой ответ уже устарел.
    if (startedAt === generation) {
      if (entries.size >= MAX_ENTRIES) entries.clear()
      entries.set(key, { body, expiresAt: Date.now() + TTL_MS })
    }
    return body
  }).finally(() => { building.delete(key) })
  building.set(key, request)
  return request
}
