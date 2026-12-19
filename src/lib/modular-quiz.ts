/**
 * Содержимое тестового квиза «Модульные дома».
 *
 * Тексты вопросов, вариантов и подписей перенесены из прототипа брифа как
 * есть, без редактуры. Маршрут — тестовый и не связан с CMS: конфиг живёт
 * в коде, чтобы страница работала на dev01 без данных CMS.
 */
export type ModularQuizQuestionId = 'term' | 'area' | 'plot' | 'payment'

/** Вариант ответа: строка или объект с подписью и весом для расчёта. */
export type ModularQuizOption =
  | string
  | { readonly label: string; readonly weight?: number }

export type ModularQuizQuestion = {
  readonly id: ModularQuizQuestionId
  readonly title: string
  readonly message: string
  readonly options: readonly ModularQuizOption[]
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
  // Перенос строки намеренный: на десктопе заголовок идёт двумя строками
  // «Получите расчет стоимости» / «вашего дома», CSS его сохраняет (pre-line).
  title: 'Получите расчет стоимости\nвашего дома',
  // Неразрывные пробелы после союзов не дают однобуквенному «и» висеть
  // в конце строки при любой ширине.
  body: 'Ответьте на 4 вопроса, мы подберём проекты и\u00A0рассчитаем стоимость строительства и\u00A0ежемесячного платежа.',
} as const

export const MODULAR_QUIZ_MANAGER = {
  name: 'Дмитрий Демин',
  role: 'Менеджер по продажам',
  photo: '/media/quiz-modular/dmitry.webp',
  intro:
    'Предложу варианты проектов и помогу выбрать нужную комплектацию под ваши запросы.',
} as const

export const MODULAR_QUIZ_CONTACTS = {
  // Короткий заголовок шага: длинная лид-форменная фраза рвала экран на
  // три строки на телефоне и раздувала панель выше остальных шагов.
  title: 'Куда отправить расчёт?',
  message: 'Спасибо, подберу варианты проектов и рассчитаю стоимость.',
} as const

/**
 * Тексты тестового и рабочего режима.
 *
 * `testMode` — единственный переключатель: пока он `true`, показываются
 * тестовые формулировки, после подключения приёмника флаг меняется на
 * `false` и берётся набор `live`. Компонент квиза не содержит этих строк
 * в JSX, поэтому смена режима не требует правок разметки.
 *
 * Когда появится ответ сервера, `live` можно собирать по `delivery`
 * (`sent` / `queued` / `failed` / `none`), не меняя компонент.
 */
export type ModularQuizCopy = {
  readonly notice: string
  readonly successTitle: string
  readonly successBody: string
  readonly doneTitle: string
}

export const MODULAR_QUIZ_COPY: {
  readonly testMode: boolean
  readonly test: ModularQuizCopy
  readonly live: ModularQuizCopy
} = {
  // Приёмник подключён: заявка уходит тем же путём, что и остальные формы
  // сайта, поэтому показываем рабочие формулировки, а не «никуда не уйдёт».
  testMode: false,
  test: {
    notice: 'Это тестовый маршрут: заявка никуда не отправится.',
    successTitle: 'Тестовая заявка принята',
    successBody:
      'Приёмник отключён: ни в CRM, ни менеджеру, ни в почту данные не ушли. В рабочей версии здесь было бы подтверждение и расчёт.',
    doneTitle: 'Тестовая заявка: данные никуда не отправлены',
  },
  live: {
    // В рабочем режиме сноски про тестовый маршрут нет.
    notice: '',
    successTitle: 'Заявка принята',
    successBody: 'Дмитрий свяжется с вами и пришлёт расчёт.',
    doneTitle: 'Заявка принята',
  },
}

/**
 * Данные квиза одним объектом — то, что получает блок `quiz` из CMS.
 *
 * Пока CMS не подключена, страница `/quiz/modular` берёт этот объект из кода.
 * Обязательные поля повторяют текущий вид: вступление, менеджер, контакты,
 * вопросы и подпись кнопки отправки.
 */
export type ModularQuizData = {
  readonly intro: { readonly title: string; readonly body: string }
  readonly manager: {
    readonly name: string
    readonly role: string
    readonly photo: string
    readonly intro: string
  }
  readonly contacts: { readonly title: string; readonly message: string }
  readonly questions: readonly ModularQuizQuestion[]
  readonly submitLabel: string
}

export const MODULAR_QUIZ: ModularQuizData = {
  intro: MODULAR_QUIZ_INTRO,
  manager: MODULAR_QUIZ_MANAGER,
  contacts: MODULAR_QUIZ_CONTACTS,
  questions: MODULAR_QUIZ_QUESTIONS,
  submitLabel: 'Оставить заявку',
}
