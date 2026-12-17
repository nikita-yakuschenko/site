import 'server-only'
import { readJournalPage, readJournalPageAt } from './archive'
import { JOURNAL_PAGE_SIZE, storyPreview, type JournalFeedFilters, type JournalFeedPage } from './content'
import { getJournalReactionTotals } from './reactions'

export async function readJournalFeed(filters: JournalFeedFilters, after?: string): Promise<JournalFeedPage> {
  const { items, next } = readJournalPage(filters, after)
  const reactions = await getJournalReactionTotals(items.map(item => item.slug))
  return { items: items.map(item => ({ story: storyPreview(item), reactions: reactions[item.slug] })), next }
}

export async function readJournalFeedAt(filters: JournalFeedFilters, page: number) {
  const { items, total } = readJournalPageAt(filters, page)
  const reactions = await getJournalReactionTotals(items.map(item => item.slug))
  return {
    items: items.map(item => ({ story: storyPreview(item), reactions: reactions[item.slug] })),
    total,
    totalPages: Math.max(1, Math.ceil(total / JOURNAL_PAGE_SIZE)),
  }
}
