/**
 * Содержимое тестового квиза «Модульные дома».
 *
 * Тексты вопросов, вариантов и подписей перенесены из прототипа брифа как
 * есть, без редактуры. Маршрут — тестовый и не связан с CMS: конфиг живёт
 * в коде, чтобы страница работала на dev01 без данных CMS.
 */
export type ModularQuizQuestionId = 'term' | 'area' | 'plot' | 'payment'

export type ModularQuizQuestion = {
  readonly id: ModularQuizQuestionId
  readonly title: string
  readonly message: string
  readonly options: readonly string[]
}

export const MODULAR_QUIZ_QUESTIONS: readonly ModularQuizQuestion[] = [
  {
    id: 'term',
    title: 'Когда планируете начать строительство?',
    message:
      'В зависимости от сроков помогу выбрать наиболее подходящую технологию.',
    options: [
      'В ближайшие 1–3 месяца',
      'В течение 6 месяцев',
      'В течение года',
      'Пока смотрю варианты',
    ],
  },
  {
    id: 'area',
    title: 'Какая площадь ближе?',
    message: 'Подберу проекты под желаемую площадь.',
    options: [
      'До 80 м²',
      '80–120 м²',
      'Больше 120 м²',
      'Нужна помощь с выбором',
    ],
  },
  {
    id: 'plot',
    title: 'Есть ли у вас участок?',
    message:
      'Соберём генплан проекта и выполним посадку дома на вашем участке до начала строительства (3D-модель).',
    options: ['Да', 'Нет'],
  },
  {
    id: 'payment',
    title: 'Какую форму приобретения рассматриваете?',
    message:
      'Поможем выбрать программу, соберём документы и получить одобрение в банке.',
    options: ['Свои средства', 'В ипотеку', 'Кредит', 'Пока не определился'],
  },
]

/** Шагов в маршруте: четыре вопроса и экран контактов. */
export const MODULAR_QUIZ_TOTAL_STEPS = MODULAR_QUIZ_QUESTIONS.length + 1

export const MODULAR_QUIZ_INTRO = {
  title: 'Получите расчет стоимости строительства вашего дома',
  body: 'Ответьте на 4 вопроса, мы подберём проекты и рассчитаем стоимость строительства и ежемесячного платежа.',
} as const

export const MODULAR_QUIZ_MANAGER = {
  name: 'Дмитрий Демин',
  role: 'Менеджер по продажам',
  photo: '/media/quiz-modular/dmitry.webp',
  intro:
    'Предложу варианты проектов и помогу выбрать нужную комплектацию под ваши запросы.',
} as const

export const MODULAR_QUIZ_CONTACTS = {
  title:
    'Оставьте ваши контакты, мы отправим варианты проектов и расчет стоимости',
  message: 'Спасибо, подберу варианты проектов и рассчитаю стоимость.',
} as const
