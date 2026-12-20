import { independentReview } from './independent-review-content'
import { optimizedSrc } from './media'

export const independentReviewPosterKey = (key: string, video: { provider: string; id: string }) =>
  `${key}.content.poster.${video.provider}-${video.id}.image`

export const independentReviewPosterFields = (key: string) =>
  independentReview.videos.map(video => ({
    key: independentReviewPosterKey(key, video),
    kind: 'image' as const,
    title: `Обложка: ${video.title}`,
    image: video.poster,
  }))

export const legacyReviewPosterKey = (key: string) =>
  `${key}.content.0.children.0.children.0.children.1.children.0.image`

function posterPath(src: string) {
  try {
    const url = new URL(src, 'https://avgst.ru')
    const path = url.pathname === '/_next/image'
      ? new URL(url.searchParams.get('url') || '/', url.origin).pathname
      : url.pathname
    // The CMS index can contain an older WebP derivative of the same stock poster.
    return path.replace(/-[0-9a-f]{16}(?=\.webp$)/i, '')
  } catch {
    return ''
  }
}

export function isStockReviewPoster(source: string | undefined, poster: string) {
  if (!source) return false
  const path = posterPath(source)
  return path === posterPath(poster) || path === posterPath(optimizedSrc(poster))
}
