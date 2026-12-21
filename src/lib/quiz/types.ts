/**
 * Публичный контракт квиза: его отдаёт CMS (`GET /api/quizzes/feed?slug=…`)
 * и читает блок сайта. Модуль чистый, без `server-only`, поэтому им пользуются
 * и серверная часть, и клиентские экраны.
 */
export type QuizOption = {
  label: string
  value: string
  tags: string[]
  weight: number
}

export type QuizQuestion = {
  key: string
  title: string
  message: string
  allowBack: boolean
  options: QuizOption[]
}

export type QuizCallToAction = { label: string; href: string }

export type QuizResultRule = {
  tags: string[]
  minScore: number
  title: string
  text: string
  cta: QuizCallToAction | null
  priority: number
}

export type QuizResult = {
  title: string
  text: string
  cta: QuizCallToAction | null
}

export type QuizContactMode = 'never' | 'always' | 'onResult'

export type QuizContact = {
  mode: QuizContactMode
  heading: string
  text: string
}

export type QuizManager = {
  name: string
  role: string
  text: string
}

export type QuizFinal = {
  title: string
  text: string
  cta: QuizCallToAction | null
}

export type PublicQuiz = {
  slug: string
  title: string
  intro: { heading: string; text: string }
  questions: QuizQuestion[]
  result: { rules: QuizResultRule[]; fallback: QuizResult }
  contact: QuizContact
  manager: QuizManager
  final: QuizFinal
  analytics: { goal: string }
}

/** Ответы: ключ вопроса → значение выбранного варианта. */
export type QuizSelections = Record<string, string>
