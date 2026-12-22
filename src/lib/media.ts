import webpAssets from '../data/webp-assets.json'
import { mediaUrl } from './media-url'

export { mediaUrl }

const imageWidths = [32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1280, 1920, 2048]
const imageQualities = [45, 60, 75, 80, 85, 90, 95]

function isCMSPhoto(src: string): boolean {
  try {
    const url = new URL(src)
    return url.origin === 'https://cms.avgst.ru' && url.pathname.startsWith('/api/media/file/') && /\.(?:jpe?g|png|webp|avif)$/i.test(url.pathname)
  } catch { return false }
}

// Sources the optimizer can read: local files and the upload hosts listed in
// images.remotePatterns for resizeable photos (CMS and Tilda covers). Everything
// else keeps its own URL; journal covers from /api/journal stay raw too.
const optimizableRemote = /^https?:\/\/(?:cms\.avgst\.ru\/api\/media\/file\/|static\.tildacdn\.com\/)/

export function canOptimizeImage(src: string): boolean {
  if (src.startsWith('/')) return !src.startsWith('//') && !src.startsWith('/api/')
  return optimizableRemote.test(src)
}

function nearestWidth(width: number): number {
  return imageWidths.find(value => value >= width) ?? 2048
}

function nearestQuality(quality: number): number {
  return imageQualities.reduce((best, value) => Math.abs(value - quality) < Math.abs(best - quality) ? value : best)
}

function storedSource(src: string): string {
  if (!src.startsWith('/')) return src
  const [pathname] = src.split(/[?#]/)
  try { return (webpAssets as Record<string, string>)[decodeURIComponent(pathname || '')] || src }
  catch { return src }
}

// Width asks the image optimizer for that slot. The stored WebP stays the source.
export function resizedSrc(src: string, width: number, quality = 75): string {
  const size = nearestWidth(width)
  const q = nearestQuality(quality)
  return `/_next/image?url=${encodeURIComponent(storedSource(src))}&w=${size}&q=${q}`
}

export function resizedSrcSet(src: string, widths: number[], quality = 75, sourceWidth?: number | null): string {
  const seen = new Set<number>()
  return widths.flatMap(width => {
    const size = nearestWidth(width)
    // Optimizer не увеличивает файл: дескриптор больше исходника заставил бы браузер растягивать его.
    const actual = sourceWidth && sourceWidth > 0 ? Math.min(size, sourceWidth) : size
    if (seen.has(actual)) return []
    seen.add(actual)
    return [`${resizedSrc(src, size, quality)} ${actual}w`]
  }).join(', ')
}

// Local assets stay pre-encoded; CMS originals need cached responsive versions.
export function optimizedSrc(src: string, width?: number, quality = 75): string {
  if (isCMSPhoto(src) && width) return resizedSrc(src, width, quality)
  if (!src || !src.startsWith('/')) return src
  if (src.startsWith('/_next/image?')) {
    const original = new URLSearchParams(src.split('?')[1]).get('url')
    return original && !original.startsWith('/_next/image') ? optimizedSrc(original, width, quality) : src
  }
  const [pathname] = src.split(/[?#]/)
  try { return (webpAssets as Record<string, string>)[decodeURIComponent(pathname || '')] || src }
  catch { return src }
}

export function optimizedSrcSet(src: string, widths: number[], quality?: number, sourceWidth?: number | null): string {
  if (isCMSPhoto(src)) return resizedSrcSet(src, widths, quality, sourceWidth)
  return optimizedSrc(src)
}

export function splitHeadline(text: string): [string, string] {
  const normalized = text.trim().replace(/\s+/g, ' ')
  const lower = normalized.toLowerCase()
  const marker = ' \u0434\u043e\u043c\u0430 '
  const idx = lower.indexOf(marker)
  if (idx > 0) {
    const cut = idx + marker.length - 1
    return [normalized.slice(0, cut), normalized.slice(cut).trim()]
  }
  const words = normalized.split(' ')
  if (words.length < 4) return [normalized, '']
  const mid = Math.ceil(words.length * 0.45)
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')]
}

export function splitProjectName(name: string): { text: string; digits: string } {
  const match = name.match(/^(.*?)(\d[\d\s-]*)$/)
  if (!match) return { text: name, digits: '' }
  return { text: (match[1] ?? '').trim(), digits: (match[2] ?? '').trim() }
}
