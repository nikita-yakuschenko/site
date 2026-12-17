import type { Metadata } from 'next'
import { journalIndexable } from './indexing'
import { journalPageFromParam } from './content'
import { JournalView } from './journal-view'

type JournalSearchParams = Promise<{ q?: string; page?: string }>

export async function generateMetadata({ searchParams }: { searchParams: JournalSearchParams }): Promise<Metadata> {
  const { q, page } = await searchParams
  const current = journalPageFromParam(page)
  return {
    title: 'Журнал о строительстве и загородной жизни',
    description: 'Практические материалы о выборе проекта, строительстве дома и жизни за городом.',
    alternates: { canonical: current > 1 && !q ? `/journal?page=${current}` : '/journal' },
    robots: { index: await journalIndexable(), follow: true },
  }
}

export default async function JournalPage({ searchParams }: { searchParams: JournalSearchParams }) {
  const { q, page } = await searchParams
  return <JournalView query={typeof q === 'string' ? q : undefined} page={journalPageFromParam(page)} />
}
