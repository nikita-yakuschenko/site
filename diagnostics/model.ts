export type Finding = {
  url: string; scenario: string; browser: string; device: string; category: string
  evidenceUrl?: string
  message: string; stack: string; severity: 'critical' | 'warning' | 'info'
  source: 'application' | 'third-party' | 'unknown'; component: string
  cause: 'confirmed' | 'unconfirmed'; fingerprint: string
}
export type DiagnosticRun = {
  scenario: string; browser: string; status: string; findings: Finding[]
  errors?: string[]; screenshot?: string; trace?: string
}
export const scenarioKey = (title: string) => title.replace(/\s+@\S+/g, '').trim()

/** The responsive remote path; local files remain pre-encoded and never go through the optimizer. */
export function expectedCMSImageOptimization(requestUrl: string, origin: string): boolean {
  try {
    const request = new URL(requestUrl)
    if (request.origin !== origin || request.pathname !== '/_next/image') return false
    const query = request.searchParams
    if (Array.from(query.keys()).length !== 3 || !['url', 'w', 'q'].every(key => query.getAll(key).length === 1)) return false
    if (![32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1280, 1920, 2048].some(width => String(width) === query.get('w'))) return false
    if (![45, 60, 75, 80, 85, 90, 95].some(quality => String(quality) === query.get('q'))) return false
    const source = new URL(query.get('url') || '')
    if (source.username || source.password || source.search || source.hash) return false
    const raster = /\.(?:jpe?g|png|webp|avif)$/i.test(source.pathname)
    const cmsPhoto = source.origin === 'https://cms.avgst.ru' && source.pathname.startsWith('/api/media/file/')
    // Old journal covers still live on Tilda; they are resized by the same optimizer.
    const tildaCover = source.origin === 'https://static.tildacdn.com'
    return raster && (cmsPhoto || tildaCover)
  } catch { return false }
}

/** Only an actual provider URL is evidence; message keywords are insufficient. */
export function captchaProviderSource(location: string) {
  try {
    const url = new URL(location)
    return url.protocol === 'https:' && ['smartcaptcha.cloud.yandex.ru', 'smartcaptcha.yandexcloud.net'].includes(url.hostname)
  } catch { return false }
}

export function applicationSource(location: string, origins: string | readonly string[]): Finding['source'] {
  try {
    const url = new URL(location)
    if (!['http:', 'https:'].includes(url.protocol)) return 'unknown'
    return (typeof origins === 'string' ? [origins] : origins).includes(url.origin) ? 'application' : 'third-party'
  } catch { return 'unknown' }
}

/** Declared at the region click, never a general regional-domain allowlist. */
export function regionNavigation(cardUrl: string) {
  const card = new URL(cardUrl)
  if (card.origin !== 'https://avgst.ru' || card.username || card.password || !/^\/catalog\/[a-z0-9-]+$/.test(card.pathname))
    throw new Error('Region navigation requires a production project card')
  const origin = 'https://msk.avgst.ru'
  const final = new URL(card.pathname + card.search + card.hash, origin).href
  const finalRequest = new URL(final)
  finalRequest.hash = ''
  const endpoint = new URL('/api/site-region', origin)
  endpoint.searchParams.set('returnTo', card.pathname + card.search + card.hash)
  let endpointRequested = false
  let finalRequested = false
  return {
    origin,
    request(raw: string) {
      if (raw === endpoint.href && !endpointRequested) { endpointRequested = true; return true }
      if (raw === finalRequest.href && endpointRequested && !finalRequested) { finalRequested = true; return true }
      return false
    },
    navigation: (raw: string) => (endpointRequested && raw === endpoint.href) || (finalRequested && raw === final),
  }
}

export function runtimeSeverity(category: string, hydration: boolean, location: string, origin: string | readonly string[]): Finding['severity'] {
  if (['scenario-failure', 'origin-escape', 'runtime-image-optimizer'].includes(category)) return 'critical'
  if (captchaProviderSource(location)) return 'warning'
  const application = applicationSource(location, origin) === 'application'
  if (hydration || (application && ['exception', 'console-error', 'script-failure', 'http-5xx'].includes(category))) return 'critical'
  if (['console-warning', 'console-error', 'navigation-fetch-cancelled'].includes(category) || (/^https?:/.test(location) && !application)) return 'warning'
  return 'info'
}
export const navigationCancellation = (message: string, navigating: boolean) =>
  navigating && /^(?:net::ERR_ABORTED|NS_BINDING_ABORTED|Load request cancelled)$/.test(message)

export const cancelledImageConsole = (browser: string, message: string, elapsedSinceCancellation?: number) =>
  browser.startsWith('firefox') && message.includes('Image corrupt or truncated.') &&
  elapsedSinceCancellation !== undefined && Math.abs(elapsedSinceCancellation) <= 500

export function webkitNavigationFetch(message: string, stack: string, browser: string, navigating: boolean, origin: string | readonly string[]) {
  if (!navigating || !browser.startsWith('webkit') || !/due to access control checks\.$/.test(message)) return false
  const url = stack.match(/^Fetch API cannot load (https?:\/\/\S+) due to access control checks\./)?.[1]
  return Boolean(url && applicationSource(url, origin) === 'application')
}

export function groupFindings(runs: DiagnosticRun[]) {
  const groups = new Map<string, { finding: Finding; count: number; runs: Set<number>; screenshots: Set<string>; traces: Set<string> }>()
  runs.forEach((run, index) => run.findings.forEach(finding => {
    const normalized = { ...finding, scenario: scenarioKey(finding.scenario), browser: run.browser }
    const key = JSON.stringify([normalized.fingerprint, normalized.scenario, normalized.browser])
    const group = groups.get(key) ?? { finding: normalized, count: 0, runs: new Set<number>(), screenshots: new Set<string>(), traces: new Set<string>() }
    group.count++; group.runs.add(index)
    if (run.screenshot) group.screenshots.add(run.screenshot)
    if (run.trace) group.traces.add(run.trace)
    groups.set(key, group)
  }))
  return [...groups.values()].map(group => ({
    ...group.finding, reproductions: group.count, syntheticRuns: group.runs.size,
    syntheticFrequency: group.runs.size / runs.filter(run => scenarioKey(run.scenario) === group.finding.scenario && run.browser === group.finding.browser).length,
    screenshots: [...group.screenshots], traces: [...group.traces],
  }))
}
