/** Origins allowed to frame CMS preview pages. Comma-separated exact origins, never a wildcard. */
const LOCAL_CMS_ORIGINS = ['http://localhost:3001', 'http://127.0.0.1:3001']

function exactOrigin(value: string, production: boolean): string | null {
  if (value.includes('*')) return null
  try {
    const url = new URL(value.trim())
    if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) return null
    if (!url.origin.startsWith(production ? 'https://' : 'http')) return null
    return url.origin
  } catch { return null }
}

export function previewFrameAncestors(env: NodeJS.ProcessEnv = process.env): string {
  const production = env.NODE_ENV === 'production'
  const configured = [env.CMS_PUBLIC_URL || (production ? 'https://cms.avgst.ru' : 'http://localhost:3001'), env.CMS_PREVIEW_FRAME_ANCESTORS || '', ...(production ? [] : LOCAL_CMS_ORIGINS)]
  const origins = configured.flatMap(value => value.split(',')).map(value => exactOrigin(value, production)).filter((origin): origin is string => Boolean(origin))
  return [...new Set(origins)].join(' ')
}
