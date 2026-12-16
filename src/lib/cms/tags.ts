// Tags are shared by CMS reads and the revalidation route so both sides cannot drift.
export const CMS_TAGS = ['projects', 'prices', 'blocks', 'pages', 'stories', 'events', 'settings'] as const

export type CmsTag = (typeof CMS_TAGS)[number]

export function isCmsTag(value: unknown): value is CmsTag {
  return typeof value === 'string' && (CMS_TAGS as readonly string[]).includes(value)
}
