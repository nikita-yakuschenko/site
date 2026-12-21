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
  intro: { heading: string; text: string }
  manager: { name: string; role: string; text: string }
  contacts: { heading: string; text: string }
  final: { title: string; text: string; cta: { label: string; href: string } | null }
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
  const manager = quiz.manager
  const final = quiz.final
  const cta = final?.cta && text(final.cta.label) && text(final.cta.href)
    ? { label: text(final.cta.label), href: text(final.cta.href) }
    : null
  return {
    slug,
    intro: { heading: text(quiz.intro?.heading), text: text(quiz.intro?.text) },
    manager: { name: text(manager?.name), role: text(manager?.role), text: text(manager?.text) },
    contacts: { heading: text(quiz.contact?.heading), text: text(quiz.contact?.text) },
    final: { title: text(final?.title), text: text(final?.text), cta },
    questions,
    contactMode: mode === 'never' || mode === 'always' ? mode : 'onResult',
  }
}
