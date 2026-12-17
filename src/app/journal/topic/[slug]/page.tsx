import { notFound, redirect } from 'next/navigation'
import { journalIndexable } from '../../indexing'
import { getJournalSection, journalPageFromParam } from '../../content'
import { JournalView } from '../../journal-view'

type TopicSearchParams = Promise<{ q?: string; format?: string; page?: string }>

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: TopicSearchParams }) {
  const topic = getJournalSection((await params).slug)
  if (!topic) notFound()
  const { page: pageParam, format } = await searchParams
  const page = journalPageFromParam(pageParam)
  const path = `/journal/topic/${topic.slug}`
  return { title: topic.title, description: topic.description, alternates: { canonical: page > 1 && format !== 'video' ? `${path}?page=${page}` : path }, robots: { index: await journalIndexable(), follow: true } }
}

export default async function TopicPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: TopicSearchParams }) {
  const topic = getJournalSection((await params).slug)
  if (!topic) notFound()
  const { q, format, page } = await searchParams
  if (topic.slug === 'news') {
    const query = new URLSearchParams()
    if (q) query.set('q', q)
    redirect(query.size ? `/journal?${query}` : '/journal')
  }
  return <JournalView topic={topic} query={typeof q === 'string' ? q : undefined} videoOnly={topic.slug === 'articles' && format === 'video'} page={journalPageFromParam(page)} />
}
