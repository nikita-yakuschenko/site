import { QUIZ_COPY, QUIZ_DELIVERY_COPY } from './copy'
import type { PublicQuiz } from './types'

// Текст маркетолога для шага «участок»: переносим принятую формулировку в сид.
export const QUIZ_PLOT_MESSAGE = 'Соберём 3d модель генплана проекта и выполним посадку дома на вашем участке до начала строительства'

/**
 * Запасной квиз «Модульные дома» из кода.
 *
 * Тот же объект наполняет запись `quizzes` в сиде, поэтому CMS и запасной
 * вариант не расходятся. Страница показывает его, когда CMS недоступна или
 * запись не опубликована: вопросы и приём ответов остаются рабочими.
 */
export const MODULAR_QUIZ: PublicQuiz = {
  slug: 'modulnye-doma',
  title: 'Модульные дома',
  intro: {
    heading: QUIZ_COPY.title,
    text: QUIZ_COPY.lead,
  },
  questions: [
    {
      key: 'term',
      title: 'Когда планируете начать строительство?',
      message: 'В зависимости от сроков помогу выбрать наиболее подходящую технологию.',
      allowBack: true,
      options: [
        { label: 'В ближайшие 1–3 месяца', value: 'soon', tags: ['fast'], weight: 2 },
        { label: 'В течение 6 месяцев', value: 'half-year', tags: ['planned'], weight: 1 },
        { label: 'В течение года', value: 'year', tags: [], weight: 0 },
        { label: 'Пока смотрю варианты', value: 'exploring', tags: [], weight: 0 },
      ],
    },
    {
      key: 'area',
      title: 'Какая площадь ближе?',
      message: 'Подберу проекты под желаемую площадь.',
      allowBack: true,
      options: [
        { label: 'До 80 м²', value: 'compact', tags: ['compact'], weight: 1 },
        { label: '80–120 м²', value: 'middle', tags: ['middle'], weight: 2 },
        { label: 'Больше 120 м²', value: 'large', tags: ['large'], weight: 3 },
        { label: 'Нужна помощь с выбором', value: 'help', tags: [], weight: 0 },
      ],
    },
    {
      key: 'plot',
      title: 'Есть ли у вас участок?',
      message: QUIZ_PLOT_MESSAGE,
      allowBack: true,
      options: [
        { label: 'Да', value: 'yes', tags: ['plot-ready'], weight: 1 },
        { label: 'Нет', value: 'no', tags: ['plot-needed'], weight: 1 },
      ],
    },
    {
      key: 'payment',
      title: 'Какую форму приобретения рассматриваете?',
      message: 'Поможем выбрать программу, соберём документы и получить одобрение в банке.',
      allowBack: true,
      options: [
        { label: 'Свои средства', value: 'cash', tags: ['cash'], weight: 2 },
        { label: 'В ипотеку', value: 'mortgage', tags: ['mortgage'], weight: 2 },
        { label: 'Кредит', value: 'credit', tags: ['credit'], weight: 1 },
        { label: 'Пока не определился', value: 'undecided', tags: [], weight: 0 },
      ],
    },
  ],
  result: {
    rules: [
      { tags: ['mortgage'], minScore: 2, title: 'Посчитаем ипотеку под модульный дом', text: 'Подберём проекты и рассчитаем ежемесячный платёж по подходящей программе.', cta: { label: 'Смотреть проекты', href: '/catalog?series=modular' }, priority: 30 },
      { tags: ['fast'], minScore: 2, title: 'Успеваем начать в этом сезоне', text: 'Проверим загрузку производства и предложим график, при котором дом успеет встать до холодов.', cta: { label: 'Обсудить сроки', href: '/contacts' }, priority: 20 },
      { tags: ['large'], minScore: 3, title: 'Подберём просторный модульный дом', text: 'Покажем проекты больше 120 м² и варианты комплектации под большую семью.', cta: { label: 'Смотреть проекты', href: '/catalog?series=modular' }, priority: 10 },
    ],
    fallback: { title: 'Подберём дом под ваши ответы', text: 'Менеджер изучит ответы и предложит проекты с расчётом стоимости.', cta: { label: 'Смотреть проекты', href: '/catalog?series=modular' } },
  },
  contact: {
    mode: 'onResult',
    heading: QUIZ_COPY.contacts.title,
    text: QUIZ_COPY.contacts.message,
  },
  manager: {
    name: QUIZ_COPY.manager.name,
    role: QUIZ_COPY.manager.role,
    text: QUIZ_COPY.contacts.message,
  },
  final: {
    title: QUIZ_DELIVERY_COPY.queued.title,
    text: QUIZ_DELIVERY_COPY.queued.body,
    cta: { label: 'Перейти к проектам', href: '/catalog' },
  },
  analytics: { goal: 'quiz_modular_lead' },
}
