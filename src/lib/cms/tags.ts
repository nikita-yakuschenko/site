// Tags are shared by CMS reads and the revalidation route so both sides cannot drift.
export const CMS_TAGS = ['projects', 'prices', 'blocks', 'pages', 'stories', 'quizzes', 'events', 'settings'] as const

export type CmsTag = (typeof CMS_TAGS)[number]

// Settings change rarely and the webhook expires the tag, so the fallback window is long.
export const SETTINGS_REVALIDATE_SECONDS = 3600

export function isCmsTag(value: unknown): value is CmsTag {
  return typeof value === 'string' && (CMS_TAGS as readonly string[]).includes(value)
}
