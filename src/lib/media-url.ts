type MediaLike = { url?: string | null } | number | string | null | undefined

/** URL из поля media CMS; пустая строка, если медиа нет. */
export function mediaUrl(media: MediaLike): string {
  if (media && typeof media === 'object' && 'url' in media && media.url) return media.url
  return ''
}
