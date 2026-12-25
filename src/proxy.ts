import { managedRedirect } from './lib/managed-redirects'
import { NextResponse, type NextRequest } from 'next/server'
import { legacyRedirect } from '../config/legacy-redirects'
import { legacyJournalRedirect } from '../config/legacy-journal-redirects'
import { listJournalSlugs } from './app/journal/archive'
import { REGION_COOKIE, SELECTED_REGION_COOKIE, MOSCOW_SITE_HOST, PRIMARY_SITE_HOST, regionFromSearch, regionFromSiteHost } from './lib/region-traffic'
import { attributionFromUrl, LEAD_ATTRIBUTION_COOKIE, readAttribution } from './lib/lead-attribution'
import { BUILT_GALLERY_COOKIE, BUILT_GALLERY_HEADER, BUILT_GALLERY_MAX_AGE, CATALOG_SESSION_COOKIE, CATALOG_SESSION_HEADER, catalogSessionSeed } from './lib/catalog/session'
import { previewFrameAncestors } from './lib/preview-frame'
import { DRAFT_PREVIEW_PATH, DRAFT_TOKEN_HEADER, readDraftPreviewToken } from './lib/draft-preview-token'

export async function proxy(request: NextRequest) {
  // Один хоп: www — зеркало основного хоста, поиск должен знать только avgst.ru.
  const host = (request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || request.headers.get('host') || request.nextUrl.hostname).toLowerCase().split(':')[0]
  if (host === `www.${PRIMARY_SITE_HOST}`) {
    return NextResponse.redirect(new URL(`https://${PRIMARY_SITE_HOST}${request.nextUrl.pathname}${request.nextUrl.search}`), 301)
  }
  const headers = new Headers(request.headers)
  const requestId = crypto.randomUUID()
  headers.set('x-avgst-request-id', requestId)
  headers.set('x-cms-page-route', request.nextUrl.pathname)
  headers.set('x-cms-editor', request.nextUrl.searchParams.has('cmsPreview') || request.nextUrl.searchParams.has('cmsIndex') ? '1' : '0')
  // Подписанная ссылка черновика открывает сохранённую версию страницы. Токен
  // приходит в адресе, поэтому черновик нельзя угадать или открыть без ссылки.
  if (request.nextUrl.pathname === DRAFT_PREVIEW_PATH) {
    const token = request.nextUrl.searchParams.get('token') || ''
    const target = readDraftPreviewToken(token)
    if (!target) return new NextResponse('Ссылка предпросмотра недействительна или устарела.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Request-ID': requestId } })
    const draftHeaders = new Headers(request.headers)
    draftHeaders.set('x-avgst-request-id', requestId)
    draftHeaders.set('x-cms-page-route', target.route)
    draftHeaders.set(DRAFT_TOKEN_HEADER, token)
    draftHeaders.set('x-cms-editor', '0')
    const draftResponse = NextResponse.rewrite(new URL(target.route, request.url), { request: { headers: draftHeaders } })
    draftResponse.headers.set('X-Request-ID', requestId)
    draftResponse.headers.set('X-Robots-Tag', 'noindex, nofollow')
    // Черновик не должен попасть ни в кэш, ни в чужой фрейм.
    draftResponse.headers.set('Cache-Control', 'no-store')
    const draftFrames = previewFrameAncestors()
    if (draftFrames) {
      draftResponse.headers.set('Content-Security-Policy', `frame-ancestors ${draftFrames}`)
      draftResponse.headers.delete('X-Frame-Options')
    } else {
      draftResponse.headers.set('X-Frame-Options', 'DENY')
    }
    return draftResponse
  }
  const savedCatalogSeed = request.cookies.get(CATALOG_SESSION_COOKIE)?.value
  const catalogSeed = request.nextUrl.pathname === '/catalog' ? catalogSessionSeed(savedCatalogSeed) : null
  const savedGallerySeed = request.cookies.get(BUILT_GALLERY_COOKIE)?.value
  const publishedProjectPage = /^\/catalog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(request.nextUrl.pathname) && !request.nextUrl.searchParams.has('cmsPreview')
  const gallerySeed = publishedProjectPage ? catalogSessionSeed(savedGallerySeed) : null
  // Supply the first render with exactly the seed being saved on its response.
  headers.delete(CATALOG_SESSION_HEADER)
  if (catalogSeed) headers.set(CATALOG_SESSION_HEADER, catalogSeed)
  headers.delete(BUILT_GALLERY_HEADER)
  if (gallerySeed) headers.set(BUILT_GALLERY_HEADER, gallerySeed)
  const hostRegion = regionFromSiteHost(request.headers.get('host') ?? request.nextUrl.hostname)
  const selected = request.cookies.get(SELECTED_REGION_COOKIE)?.value
  const manual = selected === 'nn' || selected === 'msk' ? selected : null
  const marked = hostRegion === 'msk' ? 'msk' : manual ?? regionFromSearch(request.nextUrl.search)
  const saved = request.cookies.get(REGION_COOKIE)?.value
  headers.set('x-avgst-region', marked ?? (saved === 'msk' ? 'msk' : 'nn'))
  const managed = await managedRedirect(new URL(request.url))
  if (hostRegion === 'msk' && managed?.hostname === PRIMARY_SITE_HOST) {
    managed.hostname = MOSCOW_SITE_HOST
  }
  const legacy = managed ? { url: managed, status: 308 as const } : legacyJournalRedirect(new URL(request.url), listJournalSlugs) ?? legacyRedirect(new URL(request.url))
  const response = legacy ? NextResponse.redirect(legacy.url, legacy.status) : NextResponse.next({ request: { headers } })
  response.headers.set('X-Request-ID', requestId)
  // CMS встраивает только страницы предпросмотра; остальные остаются невстраиваемыми.
  if (!legacy) {
    const preview = request.nextUrl.searchParams.has('cmsPreview') || request.nextUrl.searchParams.has('cmsIndex')
    const frameAncestors = preview ? previewFrameAncestors() : ''
    if (frameAncestors) {
      response.headers.set('Content-Security-Policy', `frame-ancestors ${frameAncestors}`)
      response.headers.delete('X-Frame-Options')
    } else {
      response.headers.set('X-Frame-Options', 'DENY')
    }
  }
  if (catalogSeed && catalogSeed !== savedCatalogSeed) response.cookies.set(CATALOG_SESSION_COOKIE, catalogSeed, { path: '/', httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' })
  if (gallerySeed && gallerySeed !== savedGallerySeed) response.cookies.set(BUILT_GALLERY_COOKIE, gallerySeed, { path: '/catalog', maxAge: BUILT_GALLERY_MAX_AGE, httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' })
  if (marked && marked !== saved) response.cookies.set(REGION_COOKIE, marked, { path: '/', sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' })
  const attribution = attributionFromUrl(request.url)
  const previous = readAttribution(request.cookies.get(LEAD_ATTRIBUTION_COOKIE)?.value)
  if (Object.keys(attribution).length && previous.ref && !attribution.ref) attribution.ref = previous.ref
  if (Object.keys(attribution).length && !request.headers.has('next-router-prefetch')) {
    response.cookies.set(LEAD_ATTRIBUTION_COOKIE, JSON.stringify({ ...attribution, landing_page: `${request.nextUrl.protocol}//${request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || request.headers.get('host') || request.nextUrl.host}${request.nextUrl.pathname}`.slice(0, 1000) }), { path: '/', httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' })
  }
  return response
}

// robots.txt и sitemap.xml заканчиваются расширением, поэтому перечислены явно:
// зеркало www должно отдавать 301 и для них.
export const config = { matcher: ['/', '/robots.txt', '/sitemap.xml', '/((?!api|_next|.*\\.[^/]+$).*)'] }
