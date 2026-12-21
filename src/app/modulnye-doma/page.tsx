import type { Metadata } from 'next'
import { BlockRenderer } from '../../components/block-renderer'
import { QuizBlock } from '../../components/quiz-block'
import { SiteChrome } from '../../components/site-chrome'
import { CmsCatalogProvider } from '../../lib/catalog/cms-provider'
import { footerAboutFor } from '../../lib/copy'
import { withHeroContent, withHeroPreviews } from '../../lib/hero-content'
import { HOME_LAYOUT } from '../../lib/home-layout'
import { applyPopularProjects } from '../../lib/popular-content'
import { readQuizPage } from '../../lib/quiz/page-data'
import { SITE } from '../../lib/site'

export const metadata: Metadata = {
  title: 'Модульные дома — проекты, цены и строительство',
  description:
    'Модульные дома под ключ: готовые проекты, стоимость, сроки производства и монтажа. Подберём проект и рассчитаем строительство.',
  alternates: { canonical: '/modulnye-doma' },
  // Пока страница тестовая: индексируемость включим по решению владельца.
  robots: { index: false, follow: false },
}

const PAGE_ROUTE = '/modulnye-doma'
const BEFORE_QUIZ = new Set(['hero', 'popularProjects'])
const AFTER_QUIZ = new Set(['mortgageShowcase', 'productionSection', 'contactsSection', 'leadForm'])
const pageBlocks = HOME_LAYOUT.filter(block => BEFORE_QUIZ.has(block.blockType) || AFTER_QUIZ.has(block.blockType))

export default async function ModularHomesPage() {
  const catalog = new CmsCatalogProvider()
  const popular = await applyPopularProjects(await withHeroContent(pageBlocks), catalog, SITE.code)
  const blocks = await withHeroPreviews(popular.blocks)
  const quiz = await readQuizPage(PAGE_ROUTE)
  const beforeQuiz = blocks.filter(block => BEFORE_QUIZ.has(block.blockType))
  const afterQuiz = blocks.filter(block => AFTER_QUIZ.has(block.blockType))
  const hasHero = blocks.some(block => block.blockType === 'hero')

  return (
    <SiteChrome
      name={SITE.name}
      phone={SITE.contacts.phone}
      email={SITE.contacts.email}
      address={SITE.contacts.address}
      navigation={[...SITE.navigation]}
      overlay={hasHero}
      footer={SITE.footer.legal}
      about={footerAboutFor(SITE.name)}
    >
      <main className="quiz-modular">
        <BlockRenderer
          blocks={beforeQuiz}
          projects={popular.projects}
          contacts={SITE.contacts}
          siteId={SITE.id}
        />
        <div id="quiz">
          <QuizBlock quiz={quiz.quiz} heading={quiz.heading} submitLabel={quiz.submitLabel} />
        </div>
        <BlockRenderer
          blocks={afterQuiz}
          projects={popular.projects}
          contacts={SITE.contacts}
          siteId={SITE.id}
        />
      </main>
    </SiteChrome>
  )
}
