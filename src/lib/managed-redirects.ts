import { redirectPath, redirectTarget, type RedirectRule } from './redirect-rules'

const REFRESH_MS = 30000
const RETRY_MS = 5000
const UPDATE_LIMIT_MS = 2000

let cached: RedirectRule[] | null = null
let expires = 0
let updating: Promise<void> | null = null

// Обновление реестра фоном: один общий промис, но путь запроса его никогда не ждёт.
export function refreshManagedRedirects(): Promise<void> {
  updating ??= update().finally(() => { updating = null })
  return updating
}

async function update(): Promise<void> {
  const startedAt = Date.now()
  const controller = new AbortController()
  let limit: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    limit = setTimeout(() => {
      controller.abort()
      reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' }))
    }, UPDATE_LIMIT_MS)
    ;(limit as unknown as { unref?: () => void }).unref?.()
  })
  let failure: string | null = null
  try {
    const registry = process.env.REDIRECT_REGISTRY_URL || `${process.env.CMS_PUBLIC_URL || 'https://cms.avgst.ru'}/api/pages/redirects`
    const read = async () => {
      const response = await fetch(registry, { cache: 'no-store', signal: controller.signal })
      if (!response.ok) throw new Error(`registry responded ${response.status}`)
      const data = await response.json()
      if (!Array.isArray(data.rules)) throw new Error('invalid registry')
      return data.rules.flatMap((rule: RedirectRule) => {
        try { return [{ source: redirectPath(rule.source, true), target: redirectPath(rule.target) }] } catch { return [] }
      })
    }
    cached = await Promise.race([read(), deadline])
    expires = Date.now() + REFRESH_MS
  } catch (error) {
    // Одна неудачная попытка не обнуляет снимок и не блокирует следующие обновления.
    expires = Date.now() + RETRY_MS
    failure = error instanceof Error ? `${error.name} ${error.message}` : 'unknown'
  } finally {
    clearTimeout(limit)
    controller.abort()
  }
  const took = Date.now() - startedAt
  // Одна строка без URL, заголовков и тел: по ней видно, что реестр не обновляется.
  if (failure) console.warn(`[redirects] registry refresh failed after ${took} ms: ${failure.replace(/https?:\/\/\S+/g, '[url]')}`)
  else if (took > UPDATE_LIMIT_MS) console.warn(`[redirects] registry refresh took ${took} ms`)
}

export async function managedRedirect(source: URL): Promise<URL | null> {
  if (process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG === '1') return null
  if (Date.now() > expires) void refreshManagedRedirects()
  const rules = cached
  if (!rules) return null // Холодный старт: страницу отдаём сразу, снимок придёт фоном.
  const nested = /^\/catalog\/(?:modulnye-doma|panelno-karkasnye-doma)\/product\/([^/]+)\/?$/.exec(source.pathname)
  try {
    const pathname = source.pathname.replace(/\/+$/, '') || '/'
    const exact = redirectTarget(pathname + source.search, rules)
    const target = exact ?? (nested ? redirectTarget(`/catalog/${nested[1]}${source.search}`, rules) : null)
    if (!target) return null
    const result = new URL(target, 'https://avgst.ru')
    if (pathname === '/catalog/doma') {
      const query = [...source.searchParams].find(([name]) => /^tfc_query\[/.test(name))?.[1]
      if (query && !result.searchParams.has('q')) result.searchParams.set('q', query)
    }
    if (/^\/catalog\/dachi(?:\/page\/\d+)?$/.test(pathname)) {
      for (const name of ['param1', 'param2', 'other']) result.searchParams.delete(name)
    }
    return result
  } catch { return null } // A malformed legacy registry cannot take the site down.
}
