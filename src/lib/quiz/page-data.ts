import 'server-only'
import { cache } from 'react'
import { connection } from 'next/server'
import { readCMSJSON } from '../cms/request'
import { cmsReadTimeout } from '../cms/budget'
import { readSnapshot } from '../cms/snapshot'
import { readCMSContent } from '../cms/content'
import { findCMSContentRecord, type ContentRecord } from '../cms/react-content'
import { decodeObject } from '../../server/cms-request'
import { readPublicQuiz } from './feed'
import type { PublicQuiz } from './types'
import type { CmsTag } from '../cms/tags'

type Part = { key?: string; quiz?: string; text?: string }

/** Блок `quiz` страницы: сам квиз и текстовые части, которые читает рендер. */
export type QuizPageData = {
  quiz: PublicQuiz | null
  /** Заголовок блока из части `quiz.heading`. */
  heading: string
  /** Подпись кнопки отправки из части `quiz.submitLabel`. */
  submitLabel: string
}

function cmsOrigin() {
  return process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
}

function partText(record: ContentRecord | undefined, key: string) {
  return record?.parts.find(part => part.key === key)?.text || ''
}

/**
 * Блок `quiz` для страницы: ссылка `quiz.quiz` выбирает запись `quizzes`,
 * заголовок и подпись кнопки приходят частями того же блока.
 *
 * Данные привязаны к маршруту: страница сама решает, какой квиз показывать,
 * а один квиз не правит другой. Ключ CMS скрыт на сервере; браузер к CMS не
 * ходит. Опубликованную версию отдаёт тот же feed, что и приём ответов,
 * поэтому черновик и удалённый квиз дают `null`.
 */
export const readQuizPage = cache(async (route: string): Promise<QuizPageData> => {
  // Чтение привязано к запросу: без этого страница собралась бы пустой на этапе build.
  await connection()
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return { quiz: null, heading: '', submitLabel: '' }
  const record = findCMSContentRecord(await readCMSContent(route), 'quiz', route)
  const slug = record?.parts.find(part => part.key === 'quiz.quiz')?.quiz
  if (!slug) return { quiz: null, heading: '', submitLabel: '' }
  const feed = await readPublicQuiz(slug, key)
  return {
    quiz: 'quiz' in feed ? feed.quiz : null,
    heading: partText(record, 'quiz.heading'),
    submitLabel: partText(record, 'quiz.submitLabel'),
  }
})

/**
 * Квиз без разметки страницы: без маршрута читается прежний путь `quiz.quiz`
 * по ключу блока — так работает обёртка `/quiz/modular`.
 */
export const readQuizForPage = cache(async (route?: string): Promise<PublicQuiz | null> => {
  if (route) return (await readQuizPage(route)).quiz
  await connection()
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return null
  const parts = await readSnapshot('content', 'key:quiz', () => readCMSJSON('content', `${cmsOrigin()}/api/blocks/content?key=quiz`, {
    headers: { Authorization: `Bearer ${key}` },
    next: { revalidate: 30, tags: ['blocks'] satisfies CmsTag[] },
    signal: AbortSignal.timeout(cmsReadTimeout('content', 3000)),
  }, data => {
    const { parts } = decodeObject(data)
    return Array.isArray(parts) ? parts as Part[] : null
  }), () => null)
  const slug = parts?.find(part => part.key === 'quiz.quiz')?.quiz
  if (!slug) return null
  const feed = await readPublicQuiz(slug, key)
  return 'quiz' in feed ? feed.quiz : null
})
