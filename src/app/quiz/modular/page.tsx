import type { Metadata } from 'next'
import { QuizBlock } from '../../../components/quiz-block'
import { SiteChrome } from '../../../components/site-chrome'
import { footerAboutFor } from '../../../lib/copy'
import { MODULAR_QUIZ } from '../../../lib/modular-quiz'
import { SITE } from '../../../lib/site'

/**
 * Тестовый маршрут квиза «Модульные дома».
 *
 * Страница живёт вне рабочей навигации и не индексируется: из меню, подвала
 * и карты сайта на неё ничего не ссылается. Заявка уходит в заглушку, CMS
 * не требуется — содержимое квиза лежит в коде.
 */
export const metadata: Metadata = {
  title: 'Квиз по модульным домам (тестовый маршрут)',
  description:
    'Тестовый маршрут квиза по модульным домам: четыре вопроса и контакты. Заявка не отправляется.',
  robots: { index: false, follow: false },
}

export default function ModularQuizPage() {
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
