import type { PublicQuiz } from './types'

export type QuizFeedResult =
  | { quiz: PublicQuiz }
  | { error: 'not-found' | 'unavailable' }

type Fetcher = (url: string, init: RequestInit) => Promise<Response>

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function cmsOrigin() {
  return process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
}

// Лёгкая проверка формы ответа CMS: битый ответ считаем недоступностью, а не 500 у себя.
function decodePublicQuiz(value: unknown): PublicQuiz | null {
  if (!value || typeof value !== 'object') return null
  const quiz = value as PublicQuiz
  if (typeof quiz.slug !== 'string' || !slugPattern.test(quiz.slug) || typeof quiz.title !== 'string' || !quiz.title) return null
  if (!Array.isArray(quiz.questions) || !quiz.questions.every(question => Boolean(question) && typeof question.key === 'string' && typeof question.title === 'string' && Array.isArray(question.options))) return null
  if (!quiz.result || !Array.isArray(quiz.result.rules) || !quiz.result.fallback || typeof quiz.result.fallback.title !== 'string') return null
  return quiz
}

/**
 * Опубликованный квиз из CMS по адресу.
 *
 * Приём ответа не доверяет браузеру ни вопросы, ни результат, поэтому
 * читает квиз тем же публичным путём, что и сайт. Короткий таймаут и
 * различимые ответы `not-found` / `unavailable` дают понятную ошибку.
 */
export async function readPublicQuiz(slug: string, key: string, send: Fetcher = fetch): Promise<QuizFeedResult> {
  try {
    const response = await send(`${cmsOrigin()}/api/quizzes/feed?slug=${encodeURIComponent(slug)}`, {
      headers: { Authorization: 'Bearer ' + key },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    })
    if (response.status === 404) return { error: 'not-found' }
    if (!response.ok) return { error: 'unavailable' }
    const data = await response.json() as { quiz?: unknown }
    const quiz = decodePublicQuiz(data?.quiz)
    return quiz ? { quiz } : { error: 'unavailable' }
  } catch {
    return { error: 'unavailable' }
  }
}
