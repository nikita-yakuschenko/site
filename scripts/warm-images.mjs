// Прогрев вариантов next/image после выпуска. Кэш оптимизатора лежит в контейнере
// (<distDir>/cache/images) и после деплоя пуст: пачка холодных промахов упирается
// в жёсткий 7-секундный таймаут upstream и отдаёт 504. Скрипт идёт по страницам
// последовательно с малой параллельностью; не-200 только логируются.
const base = (process.env.WARM_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '')
const origin = new URL(base).origin
const concurrency = Math.max(1, Math.min(3, Number(process.env.WARM_CONCURRENCY) || 2))
const timeoutMs = Math.max(1000, Number(process.env.WARM_TIMEOUT_MS) || 20000)
const extraCards = Math.max(0, Number(process.env.WARM_CARDS) || 3)
const userAgent = 'avgst-warm-images/1.0'
const started = Date.now()

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function fetchPage(pathname) {
  const attempts = 10
  for (let attempt = 1; attempt <= attempts; attempt++) {
    let status = 0, html = '', error = ''
    try {
      const response = await fetch(origin + pathname, { headers: { 'user-agent': userAgent }, signal: AbortSignal.timeout(timeoutMs) })
      status = response.status
      html = status === 200 ? await response.text() : ''
    } catch (failure) {
      error = String(failure).slice(0, 120)
    }
    // Выпуск может ещё докатываться: ждём, пока origin оживёт, но не бесконечно.
    const retryable = status === 0 || status >= 500
    if (!retryable || attempt === attempts) return { status, html, error, attempts: attempt }
    await sleep(3000)
  }
}

const pages = new Map()
const catalog = await fetchPage('/catalog')
pages.set('/catalog', catalog)
const pageList = ['/', '/catalog', '/journal']
if (catalog.html) {
  const hrefs = [...new Set([...catalog.html.matchAll(/href="([^"]+)"/g)].map(match => match[1].replaceAll('&amp;', '&')))]
  for (const href of hrefs) {
    if (extraCards > 0 && pageList.length >= 3 + extraCards) break
    if (!/^\/catalog\/[^/?#]+$/.test(href) || pageList.includes(href)) continue
    pageList.push(href)
  }
}
for (const pathname of pageList) {
  if (!pages.has(pathname)) pages.set(pathname, await fetchPage(pathname))
}

const variants = new Map()
const attribute = /(?:src|srcSet|srcset|imageSrcSet|imagesrcset)="([^"]+)"/g
for (const [pathname, page] of pages) {
  if (!page.html) continue
  for (const match of page.html.replaceAll('&amp;', '&').matchAll(attribute)) {
    for (const part of match[1].split(',')) {
      const candidate = part.trim().split(/\s+/)[0]
      if (!candidate || !candidate.includes('/_next/image?')) continue
      const parsed = new URL(candidate, base)
      if (parsed.pathname !== '/_next/image') continue
      const href = new URL(parsed.pathname + parsed.search, base).href
      if (!variants.has(href)) variants.set(href, pathname)
    }
  }
}

const queue = [...variants.keys()]
const results = []
let done = 0
async function worker() {
  for (;;) {
    const url = queue.shift()
    if (!url) return
    const at = Date.now()
    try {
      const response = await fetch(url, { headers: { 'user-agent': userAgent }, signal: AbortSignal.timeout(timeoutMs) })
      const body = await response.arrayBuffer()
      results.push({ url, status: response.status, ms: Date.now() - at, bytes: body.byteLength, cache: response.headers.get('x-nextjs-cache') || '' })
    } catch (failure) {
      results.push({ url, status: 0, ms: Date.now() - at, bytes: 0, cache: '', error: String(failure).slice(0, 120) })
    }
    done++
    if (done % 25 === 0) console.log(`warm: ${done}/${variants.size}`)
  }
}
await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, worker))

const ok = results.filter(result => result.status === 200)
const failed = results.filter(result => result.status !== 200)
const bytes = results.reduce((sum, result) => sum + result.bytes, 0)
const hit = results.filter(result => result.cache === 'HIT').length
const seconds = ((Date.now() - started) / 1000).toFixed(1)
for (const [pathname, page] of pages) {
  if (page.status !== 200) console.log(`warm: страница ${pathname} — ${page.status || page.error} после ${page.attempts} попыток`)
}
for (const result of failed) console.log(`warm: не-200 ${result.status || result.error} ${result.url}`)
console.log(`warm: ${base} страниц ${pages.size}, вариантов ${variants.size}, 200 ${ok.length}, не-200 ${failed.length}, кэш HIT ${hit}/${results.length}, ${(bytes / 1e6).toFixed(1)} MB, ${seconds} с`)
