import type { PublicQuiz, QuizContactMode, QuizOption } from './types'

/**
 * Квиз в виде, пригодном для рендера.
 *
 * Вариант уже пара «надпись / значение»: подпись показывает кнопку, значение
 * уходит в заявку и сверяется с CMS на сервере. Пустой или неопубликованный
 * квиз — `null`, блок не рисует пустую рамку.
 */
export type QuizModel = {
  slug: string
  questions: {
    key: string
    title: string
    message: string
    options: { label: string; value: string }[]
  }[]
  contactMode: QuizContactMode
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function readOption(option: unknown): { label: string; value: string } | null {
  if (!option || typeof option !== 'object') return null
  const item = option as Partial<QuizOption>
  const label = text(item.label)
  const value = text(item.value) || label
  return label && value ? { label, value } : null
}

export function quizModel(value: unknown): QuizModel | null {
  if (!value || typeof value !== 'object') return null
  const quiz = value as Partial<PublicQuiz>
  const slug = text(quiz.slug)
  if (!slug) return null
  const questions = Array.isArray(quiz.questions)
    ? quiz.questions.map((question, index) => {
      const key = text(question?.key) || `q${index + 1}`
      const options = Array.isArray(question?.options)
        ? question.options.map(readOption).filter((option): option is { label: string; value: string } => Boolean(option))
        : []
      return { key, title: text(question?.title), message: text(question?.message), options }
    })
    : []
  if (!questions.length || questions.some(question => !question.title || !question.options.length)) return null
  const mode = quiz.contact?.mode
  return {
    slug,
    questions,
    contactMode: mode === 'never' || mode === 'always' ? mode : 'onResult',
  }
}
