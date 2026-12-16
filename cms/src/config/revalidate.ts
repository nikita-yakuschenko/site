let warnedMissingConfig = false

// Сайт держит ISR-кэш по тегам. Сохранение не ждёт сайт: ошибка доставки только пишется в лог.
export function notifySiteRevalidate(tags: string[]) {
  const url = process.env.CMS_REVALIDATE_URL
  const secret = process.env.CMS_REVALIDATE_SECRET
  if (!url || !secret) {
    if (!warnedMissingConfig) console.warn('[cms] CMS_REVALIDATE_URL или CMS_REVALIDATE_SECRET не заданы — сайт не узнает об устаревших тегах')
    warnedMissingConfig = true
    return
  }
  const unique = [...new Set(tags)]
  void fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
    body: JSON.stringify({ tags: unique }),
    signal: AbortSignal.timeout(2000),
  }).then(response => {
    if (!response.ok) console.warn(`[cms] Сайт не принял устаревшие теги ${unique.join(', ')}: статус ${response.status}`)
  }).catch(error => {
    console.warn(`[cms] Не удалось сообщить сайту об устаревших тегах ${unique.join(', ')}: ${error instanceof Error ? error.name : 'Error'}`)
  })
}
