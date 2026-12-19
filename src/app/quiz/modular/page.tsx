import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { QuizBlock } from '../../../components/quiz-block'
import { SiteChrome } from '../../../components/site-chrome'
import { footerAboutFor } from '../../../lib/copy'
import { MODULAR_QUIZ } from '../../../lib/modular-quiz'
import { isQuizStandaloneEnabled } from '../../../lib/quiz-standalone'
import { SITE } from '../../../lib/site'

/**
 * Тестовый маршрут квиза «Модульные дома».
 *
 * Страница живёт вне рабочей навигации и не индексируется: из меню, подвала
 * и карты сайта на неё ничего не ссылается. Заявка уходит в заглушку, CMS
 * не требуется — содержимое квиза лежит в коде.
 */

// Флаг включается окружением dev01, поэтому страницу нельзя пререндерить на
// сборке: образ общий, и решение о 404 принимается на каждом запросе.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Квиз по модульным домам (тестовый маршрут)',
  description:
    'Тестовый маршрут квиза по модульным домам: четыре вопроса и контакты. Заявка не отправляется.',
  robots: { index: false, follow: false },
}

export default function ModularQuizPage() {
  if (!isQuizStandaloneEnabled()) notFound()
  return (
    <SiteChrome
      name={SITE.name}
      phone={SITE.contacts.phone}
      email={SITE.contacts.email}
      address={SITE.contacts.address}
      navigation={[...SITE.navigation]}
      footer={SITE.footer.legal}
      about={footerAboutFor(SITE.name)}
    >
      <main>
        <QuizBlock quiz={MODULAR_QUIZ} />
      </main>
    </SiteChrome>
  )
}
