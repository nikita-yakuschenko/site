// Old blog articles migrated into the journal: /tpost/<hash>-<slug>,
// /articles/<hash>-<slug> and /articles/tpost/<hash>-<slug> → /journal/<slug>. The old site has no such
// pages any more, so an unknown slug must 404 instead of bouncing the crawler
// to old.avgst.ru. A separate block from legacy-redirects.ts so catalog rules
// can change without conflicts.
const oldBlogArticle = /^\/(?:articles\/)?tpost\/[a-z0-9]{10}-([a-z0-9-]+)$/

const oldDirectArticle = /^\/articles\/([a-z0-9]{10})-([a-z0-9-]+)$/

export const isOldBlogArticle = (path: string) => oldBlogArticle.test(path) || oldDirectArticle.test(path)

export function legacyJournalRedirect(source: URL, journalSlugs: () => readonly string[]): { url: URL; status: 301 } | null {
  const path = source.pathname.replace(/\/+$/, '')
  const slug = oldBlogArticle.exec(path)?.[1] ?? oldDirectArticle.exec(path)?.[2]
  if (!slug || !journalSlugs().includes(slug)) return null
  const url = new URL(source)
  url.pathname = `/journal/${slug}`
  return { url, status: 301 }
}
