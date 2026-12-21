import type { Metadata } from 'next'
import { BlockRenderer } from '../../components/block-renderer'
import { ExpositionVisit } from '../../components/exposition-visit'
import { PopularProjects } from '../../components/popular-projects'
import { QuizBlock } from '../../components/quiz-block'
import { SiteChrome } from '../../components/site-chrome'
import { CmsCatalogProvider } from '../../lib/catalog/cms-provider'
import { footerAboutFor } from '../../lib/copy'
import { withHeroContent, withHeroPreviews } from '../../lib/hero-content'
import { HOME_LAYOUT } from '../../lib/home-layout'
import { applyPopularProjects } from '../../lib/popular-content'
import { MODULAR_QUIZ } from '../../lib/quiz/modular-quiz'
import { readQuizPage } from '../../lib/quiz/page-data'
import { SITE } from '../../lib/site'
import { isCMSUnavailable } from '../../server/cms-request'
import { unstable_rethrow } from 'next/navigation'

export const metadata: Metadata = {
  title: 'Модульные дома — проекты, цены и строительство',
  description:
    'Модульные дома под ключ: готовые проекты, стоимость, сроки производства и монтажа. Подберём проект и рассчитаем строительство.',
  alternates: { canonical: '/modulnye-doma' },
  // Пока страница тестовая: индексируемость включим по решению владельца.
  robots: { index: false, follow: false },
}

const PAGE_ROUTE = '/modulnye-doma'
const BEFORE_QUIZ = new Set(['hero'])
const AFTER_QUIZ = new Set(['popularProjects', 'mortgageShowcase', 'productionSection', 'contactsSection', 'leadForm'])
const pageBlocks = HOME_LAYOUT.filter(block => BEFORE_QUIZ.has(block.blockType) || AFTER_QUIZ.has(block.blockType))

export default async function ModularHomesPage() {
  const catalog = new CmsCatalogProvider()
  const heroBlocks = await withHeroContent(pageBlocks)
  // CMS может не ответить: страница остаётся рабочей без проектов и с квизом из кода.
  const popular = await applyPopularProjects(heroBlocks, catalog, SITE.code).catch(error => {
    unstable_rethrow(error)
    if (!isCMSUnavailable(error)) throw error
    return { blocks: heroBlocks, projects: [] }
  })
  const blocks = await withHeroPreviews(popular.blocks)
  const quiz = await readQuizPage(PAGE_ROUTE)
  const beforeQuiz = blocks.filter(block => BEFORE_QUIZ.has(block.blockType))
  const popularBlock = blocks.find(block => block.blockType === 'popularProjects')
  const afterVisit = blocks.filter(block => AFTER_QUIZ.has(block.blockType) && block.blockType !== 'popularProjects')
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
          {/* CMS может не ответить: тогда вопросы и приём заявки берутся из кода. */}
          <QuizBlock
            quiz={quiz.quiz ?? MODULAR_QUIZ}
            heading={quiz.heading}
            submitLabel={quiz.submitLabel}
          />
        </div>
        {/* Общий блок рисуем напрямую, как в прототипе: BlockRenderer ставит
            проектную ленту в Suspense, и она приходит в HTML после визита. */}
        {popularBlock && <PopularProjects block={popularBlock} projects={popular.projects} />}
        <ExpositionVisit showLead withCta />
        <BlockRenderer
          blocks={afterVisit}
          projects={popular.projects}
          contacts={SITE.contacts}
          siteId={SITE.id}
        />
      </main>
    </SiteChrome>
  )
}
