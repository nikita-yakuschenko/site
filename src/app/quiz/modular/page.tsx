import type { Metadata } from 'next'
import { IconArrowUpRight } from '@tabler/icons-react'
import { BlockRenderer } from '../../../components/block-renderer'
import { ExpositionVisit } from '../../../components/exposition-visit'
import { PageHero } from '../../../components/page-hero'
import { PopularProjects } from '../../../components/popular-projects'
import { QuizBlock } from '../../../components/quiz-block'
import { ScrollTo } from '../../../components/scroll-to'
import { SiteChrome } from '../../../components/site-chrome'
import { CmsCatalogProvider } from '../../../lib/catalog/cms-provider'
import { footerAboutFor, nbspText } from '../../../lib/copy'
import { HOME_LAYOUT } from '../../../lib/home-layout'
import { applyPopularProjects } from '../../../lib/popular-content'
import { MODULAR_QUIZ } from '../../../lib/quiz/modular-quiz'
import { readQuizBlock } from '../../../lib/quiz/page-data'
import { SITE } from '../../../lib/site'
import { siteContacts } from '../../../server/site-contacts'

/**
 * Тестовый маршрут квиза «Модульные дома».
 *
 * Страница живёт вне рабочей навигации и не индексируется: из меню, подвала
 * и карты сайта на неё ничего не ссылается. Порядок и смысл разделов взяты
 * из утверждённого прототипа; сами разделы собраны из принятых блоков сайта.
 * Вопросы, варианты и режим контактов приходят из CMS: блок `quiz` ссылается
 * на запись `quizzes`, страница отдаёт их готовыми. Остальное читается тем же
 * путём, что и на главной.
 */
export const metadata: Metadata = {
  title: 'Модульные дома: расчёт стоимости строительства',
  description:
    'Квиз по модульным домам: четыре вопроса, подборка проектов и расчёт стоимости строительства.',
  robots: { index: false, follow: false },
}

const popularBlocks = HOME_LAYOUT.filter(
  block => block.blockType === 'popularProjects',
).map(block => ({ ...block, muted: false }))

/* Формы карточек программ: квиз принимает заявку здесь же, не уводя на
   страницы программ. Заголовок и текст у каждой программы свои. */
const SHOWCASE_LEAD_FORMS = {
  family: {
    heading: 'Рассчитать платёж по ипотеке под 3,9%',
    body: 'Оставьте контакты: рассчитаем платёж и подскажем, какие документы понадобятся.',
    formId: 'quiz-family-mortgage',
  },
  personalLoan: {
    heading: 'Узнать условия потребительского кредита на строительство',
    body: 'Оставьте контакты: подберём программу, рассчитаем платёж и подскажем, какие документы понадобятся.',
    formId: 'quiz-personal-loan',
  },
  basic: {
    heading: 'Рассчитать платёж по базовой ипотечной программе',
    body: 'Оставьте контакты: рассчитаем платёж и подскажем, какие документы понадобятся.',
    formId: 'quiz-basic-mortgage',
  },
}

/* Заводской раздел остаётся блоком главной; заголовок и лид — из прототипа.
   Второй выход «Экскурсии» в прототипе не нужен: там одна запись на экскурсию. */
const showcaseBlocks = HOME_LAYOUT.filter(
  block => block.blockType === 'mortgageShowcase',
).map(block => ({
  ...block,
  heading: 'Выберите своё решение для крупных планов',
  body: 'Семейная ипотека под 3,9% и другие кредитные продукты на строительство дома.',
  // IT-ипотеки на странице квиза нет: карточка живёт только на главной.
  hideIt: true,
  // «Выбрать проект» на квизе нет: выбор проекта идёт через сам квиз.
  hideChooseProject: true,
  leadForms: SHOWCASE_LEAD_FORMS,
}))
const factoryBlocks = HOME_LAYOUT.filter(
  block => block.blockType === 'productionSection',
).map(block => ({
  ...block,
  headingLines: ['Посмотрите', 'производство', 'вживую'],
  body: [
    'Приходите на экскурсию: покажем, как изготавливаем домокомплекты, и ответим на вопросы о вашем будущем доме.',
  ],
  moreHref: undefined,
  moreLabel: undefined,
  /* В прототипе у завода нет ряда «Как это происходит»: оставляем рассказ,
     кадр и запись на экскурсию. */
  steps: [],
}))
const contactBlocks = HOME_LAYOUT.filter(
  block => block.blockType === 'contactsSection' || block.blockType === 'leadForm',
).map(block => {
  if (block.blockType === 'contactsSection') {
    return {
      ...block,
      muted: false,
      body: 'Напишите или позвоните, ответим по проектам, просмотру дома, срокам и стоимости строительства.',
    }
  }
  if (block.blockType === 'leadForm') {
    return {
      ...block,
      heading: 'Оставить заявку',
      body: 'Оставьте телефон, запишем на просмотр дома или подготовим расчёт строительства.',
      submitLabel: 'Оставить заявку',
    }
  }
  return block
})

export default async function ModularQuizPage() {
  const contacts = await siteContacts()
  const [{ blocks: [popularBlock], projects }, quiz] = await Promise.all([
    applyPopularProjects(popularBlocks, new CmsCatalogProvider(), SITE.code),
    readQuizBlock(),
  ])

  return (
    <SiteChrome
      name={SITE.name}
      email={SITE.contacts.email}
      address={SITE.contacts.address}
      navigation={[...SITE.navigation]}
      overlay={false}
      footer={SITE.footer.legal}
      about={footerAboutFor(SITE.name)}
    >
      <main className="exposition-page quiz-modular">
        <PageHero
          headingId="modular-quiz-title"
          sectionClassName="modular-quiz-hero"
          variant="family"
          title={
            <>
              {nbspText('Рассчитаем стоимость строительства модульного дома')}
              <br />
              <span className="page-hero__accent">{nbspText('от Авангард Строй')}</span>
            </>
          }
          description={nbspText(
            'Отправим каталог проектов с ценами, планировками расчётом ежемесячного платежа',
          )}
          image="/img/hero-winter.jpg"
          imageAlt="Зимний модульный дом с террасой"
          actions={
            <ScrollTo target="quiz" className="btn btn-yellow">
              Получить расчёт
              <IconArrowUpRight size={18} stroke={2} aria-hidden="true" />
            </ScrollTo>
          }
        />
        <div id="quiz">
          {/* CMS может не ответить: тогда вопросы и приём заявки берутся из кода. */}
          <QuizBlock quiz={quiz.quiz ?? MODULAR_QUIZ} heading={quiz.heading} submitLabel={quiz.submitLabel} />
        </div>
        {popularBlock && (
          <PopularProjects id="projects" block={popularBlock} projects={projects} highlightCards />
        )}
        <ExpositionVisit showLead withCta />
        <BlockRenderer
          blocks={[...showcaseBlocks, ...factoryBlocks]}
          projects={projects}
          siteId={SITE.id}
        />
        <BlockRenderer
          blocks={contactBlocks}
          projects={projects}
          contacts={contacts}
          siteId={SITE.id}
        />
      </main>
    </SiteChrome>
  )
}
