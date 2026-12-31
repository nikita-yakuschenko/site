import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import sharp from 'sharp'
import { connection } from 'next/server'
import { copy } from './copy'
import { DEFAULT_REGIONAL_SUFFIX } from './regional-suffix'
import type { LayoutBlock } from '../components/block-renderer'
import type { HeroMessage, HeroPromo } from '../components/hero-carousel'
import type { CmsTag } from './cms/tags'
import { cmsReadTimeout } from './cms/budget'
import { readSnapshot } from './cms/snapshot'
import { CMSUnavailableError, fetchCMS } from '../server/cms-request'

type Part = { key?: string; title?: string; text?: string; textMore?: string; href?: string; action?: string; url?: string; form?: string; image?: string; imageMobile?: string }

const readHeroParts = cache(async (): Promise<Part[] | null> => {
  await connection()
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return null
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  return readSnapshot('content', 'hero', async () => {
    const response = await fetchCMS(`${origin}/api/blocks/content?key=hero`, { headers: { Authorization: `Bearer ${key}` }, next: { revalidate: 30, tags: ['blocks'] satisfies CmsTag[] }, signal: AbortSignal.timeout(cmsReadTimeout('content', 3000)) })
    if (!response.ok) throw new CMSUnavailableError('content', 'http', response.status)
    const data = await response.json()
    return Array.isArray(data.parts) ? data.parts as Part[] : null
  }, () => null)
})

// Saved hero copy replaces the coded banner. A cleared subtitle is removed.
export async function withHeroContent(blocks: readonly LayoutBlock[]): Promise<LayoutBlock[]> {
  const parts = await readHeroParts()
  const part = (key: string) => parts?.find(item => item.key === key)
  return blocks.map(block => {
    if (block.blockType !== 'hero') return block
    const message = { ...(block.message as HeroMessage) }
    const promos = (Array.isArray(block.promos) ? block.promos as HeroPromo[] : []).map(promo => ({ ...promo }))
    const heading = part('hero.heading')
    const regional = part('hero.regionalSuffix')
    message.regionalSuffix = regional ? { nn: regional.text ?? '', msk: regional.textMore ?? '' } : { ...DEFAULT_REGIONAL_SUFFIX }
    const subtitle = part('hero.subtitle')
    const button = part('hero.button')
    const background = part('hero.background')
    if (heading?.text) message.heading = heading.text
    // Пустой подзаголовок в CMS снимает текст. Раньше пустая строка считалась «поле не задано» и оставалась фраза из кода.
    if (subtitle) message.text = subtitle.text || ''
    if (button?.text) message.cta = button.text
    if (button?.href) message.href = button.href
    if (background?.image) message.image = background.image
    if (background?.imageMobile) message.imageMobile = background.imageMobile
    for (const item of parts ?? []) {
      const match = /^hero\.promo\.(\d+)$/.exec(item.key || '')
      if (!match) continue
      const promo = promos[Number(match[1])]
      if (!promo) continue
      if (item.title) promo.heading = item.title
      if (item.text) promo.text = item.text
      if (item.textMore) promo.eyebrow = item.textMore
      // В CMS лежит «Семейная и IT ипотека», но программы IT на сайте нет (#100, #106).
      // Подменяем по ключу части: сама часть в CMS остаётся, позиционные ключи не сдвигаются.
      if (item.key === 'hero.promo.0' && item.textMore?.includes('IT')) promo.eyebrow = copy.familyMortgage.eyebrow
      if (item.href) promo.cta = item.href
      promo.action = item.action === 'link' ? 'link' : 'form'
      promo.url = item.url || ''
      promo.formKey = item.form || ''
      if (item.image) { promo.image = item.image; promo.cutout = false }
    }
    return { ...block, message, promos }
  })
}


// A tiny inline preview avoids an empty hero while the responsive image loads.
const heroPreview = unstable_cache(async (source: string) => {
  const url = new URL(source, 'https://avgst.ru')
  if (url.origin !== 'https://cms.avgst.ru' || !url.pathname.startsWith('/api/media/file/')) return undefined
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2000) })
    if (!response.ok) return undefined
    const image = await sharp(Buffer.from(await response.arrayBuffer())).resize({ width: 128 }).webp({ quality: 55 }).toBuffer()
    return `data:image/webp;base64,${image.toString('base64')}`
  } catch { return undefined }
}, ['hero-inline-preview-v2'], { revalidate: 86400 })

export async function withHeroPreviews(blocks: LayoutBlock[]): Promise<LayoutBlock[]> {
  return Promise.all(blocks.map(async block => {
    if (block.blockType !== 'hero') return block
    const message = block.message as HeroMessage
    const [imagePreview, mobilePreview] = await Promise.all([heroPreview(message.image), message.imageMobile ? heroPreview(message.imageMobile) : undefined])
    return { ...block, message: { ...message, imagePreview, mobilePreview } }
  }))
}
