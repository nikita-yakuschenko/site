import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { IconArrowRight } from '@tabler/icons-react'
import { type JournalSection } from './content'
import { readJournalFeed, readJournalFeedAt } from './feed-data'
import { JournalFeed } from './journal-feed'
import { StoryCard } from './story-card'
import { JournalMortgageBanner } from './journal-inserts'

function JournalPagination({ page, totalPages, href }: { page: number; totalPages: number; href: (page: number) => string }) {
  if (totalPages <= 1) return null
  return <nav className="journal-pagination" aria-label="Страницы журнала">
    {page > 1
      ? <Link className="btn btn-outline-dark" href={href(page - 1)} rel="prev">Предыдущая страница</Link>
      : <span />}
    <span className="journal-pagination-status">Страница {page} из {totalPages}</span>
    {page < totalPages
      ? <Link className="btn btn-outline-dark" href={href(page + 1)} rel="next">Следующая страница</Link>
      : <span />}
  </nav>
}

export async function JournalView({ topic, query, videoOnly = false, page = 1 }: { topic?: JournalSection; query?: string; videoOnly?: boolean; page?: number }) {
  const needle = query?.trim().slice(0, 100).toLocaleLowerCase('ru')
  const allArticles = topic?.slug === 'articles'
  const filters = { topic: allArticles ? undefined : topic?.slug, query: needle, videoOnly }
  const basePath = topic ? `/journal/topic/${topic.slug}` : '/journal'
  const pageHref = (target: number) => target > 1 ? `${basePath}?page=${target}` : basePath
  const showBanners = !needle && !videoOnly
  const header = <>
    {topic && <nav className="journal-crumb" aria-label="Хлебные крошки"><Link href="/journal">Главная</Link><span aria-current="page">{topic.title}</span></nav>}
    {topic && <header className="journal-intro"><h1>{topic.title}</h1></header>}
  </>
  const footer = <section className="journal-product">
    <div><h2>Подберите проект дома под ваш участок</h2><p>Сравните площади, планировки и технологии в каталоге «Авангард Строй».</p><Link href="/catalog">Открыть каталог <IconArrowRight size={18} aria-hidden /></Link></div>
    <div className="journal-cover"><Image src="/fixtures/house-6.jpg" alt="Загородный дом с крытой террасой" fill sizes="(max-width: 760px) 100vw, 40vw" /></div>
  </section>

  if (showBanners) {
    const current = await readJournalFeedAt(filters, page)
    if (page > current.totalPages) notFound()
    const first = page === 1 ? current.items[0] : undefined
    const feed = first ? current.items.slice(1) : current.items
    return <>
      {header}
      <section className="journal-list" aria-label="Публикации журнала">
        {first && <>
          {allArticles
            ? <div className="journal-feed"><StoryCard story={first.story} reactions={first.reactions} /></div>
            : <StoryCard story={first.story} featured reactions={first.reactions} />}
          <div className="journal-feed-main-banner"><JournalMortgageBanner /></div>
        </>}
        {feed.length > 0 && <div className="journal-feed">{feed.map(item => <StoryCard story={item.story} reactions={item.reactions} key={item.story.slug} />)}</div>}
        {!current.total && <p>В этой подборке пока нет материалов.</p>}
        <JournalPagination page={page} totalPages={current.totalPages} href={pageHref} />
      </section>
      {footer}
    </>
  }

  const firstPage = await readJournalFeed(filters)
  const feedKey = JSON.stringify(filters)
  return <>
    {header}
    <section className="journal-list" aria-label={!needle ? 'Публикации журнала' : undefined}>
      {needle && <h2>Результаты поиска</h2>}
      {firstPage.items.length > 0 && <JournalFeed key={feedKey} filters={filters} firstPage={firstPage} />}
      {!firstPage.items.length && <p>{needle ? 'По этому запросу ничего не найдено.' : 'В этой подборке пока нет материалов.'}</p>}
    </section>
    {footer}
  </>
}
