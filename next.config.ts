import type { NextConfig } from 'next'
import { LEGACY_MOSCOW_SITE_HOST, MOSCOW_SITE_HOST } from './src/lib/region-traffic'
import { IMAGE_WIDTHS } from './src/lib/media'
import webpAssets from './src/data/webp-assets.json'
import { existsSync, readFileSync } from 'node:fs'

const identity = process.env.NODE_ENV === 'production' && existsSync('build/identity.json')
  ? JSON.parse(readFileSync('build/identity.json', 'utf8')) as { version: string; commit: string; buildId: string; sourceDirty: boolean | null }
  : null

const nextConfig: NextConfig = {
  experimental: { agentUpgrade: 'security' },
  // Сборка в самодостаточный сервер: в образ едет только то, что нужно рантайму.
  output: 'standalone',
  reactStrictMode: true,
  ...(identity ? { generateBuildId: async () => identity.buildId } : {}),
  // A large shared stylesheet must cache separately: inlineCss duplicates it
  // inside both server HTML and the React Server Component payload.
  poweredByHeader: false,
  // Playwright / локальный доступ по 127.0.0.1 к dev-ресурсам Next.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  // Битрикс дописывает bis_skin_checked в DOM. Next тащит этот hydration в терминал.
  // Расширение остаётся, смотреть живые ошибки браузера — в DevTools.
  logging: {
    browserToTerminal: false,
  },
  // Версия и коммит пробрасываются в серверные логи и мониторинг.
  env: {
    APP_VERSION: identity?.version ?? process.env.APP_VERSION ?? '0.1.0',
    APP_COMMIT: identity?.commit ?? process.env.APP_COMMIT ?? 'unknown',
    APP_BUILD_ID: identity?.buildId ?? 'unknown',
    APP_SOURCE_DIRTY: identity?.sourceDirty == null ? 'unknown' : String(identity.sourceDirty),
  },
  // CMS uploads retain their originals; cache resized versions for each screen.
  images: {
    // Only the widths the CMS can hand out as frames: a variant outside this
    // list would be a second copy of the same photo. Small local icons are
    // pre-encoded and the optimizer never enlarges them, so no smaller steps.
    deviceSizes: [...IMAGE_WIDTHS],
    imageSizes: [],
    // Only the qualities the components actually pass; keep in sync with media.ts.
    qualities: [45, 60, 75, 80, 85, 90, 95],
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'new.avgst.ru', pathname: '/**' },
      { protocol: 'https', hostname: 'cms.avgst.ru', pathname: '/api/media/file/**' },
      // Old journal covers are still served from Tilda.
      { protocol: 'https', hostname: 'static.tildacdn.com', pathname: '/**' },
      { protocol: 'http', hostname: 'localhost', port: '3001', pathname: '/api/media/file/**' },
    ],
  },
  // Политики и правила в корне; старые /legal/* и /personal-data → редирект.
  async headers() {
    // Assets under these directories are only images with stable content: they are
    // served by exact path (hashed WebP goes through /generated/webp rewrites).
    const imageDirs = ['/img', '/media', '/persons', '/promo', '/series', '/fixtures', '/logos']
    return [
      { source: '/generated/webp/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      ...imageDirs.map(dir => ({ source: `${dir}/:path*`, headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] })),
    ]
  },
  async rewrites() {
    // Internal image requests must receive image bytes, not an HTTP redirect.
    return Object.entries(webpAssets as Record<string, string>).map(([source, destination]) => ({
      source: source.replace(/[()+*?:{}\\]/g, '\\$&'), destination,
    }))
  },
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: `(?:${[LEGACY_MOSCOW_SITE_HOST, `www.${LEGACY_MOSCOW_SITE_HOST}`, `www.${MOSCOW_SITE_HOST}`].join('|').replaceAll('.', '\\.')})` }],
        destination: `https://${MOSCOW_SITE_HOST}/:path*`,
        permanent: true,
      },
      {
        source: '/legal/cookies',
        destination: '/cookies',
        permanent: true,
      },
      {
        source: '/legal/privacy',
        destination: '/privacy',
        permanent: true,
      },
      {
        source: '/legal/referral',
        destination: '/referral',
        permanent: true,
      },
      {
        source: '/personal-data',
        destination: '/privacy',
        permanent: true,
      },
    ]
  },
}

export default nextConfig
