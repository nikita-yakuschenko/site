import 'server-only'
import { cache } from 'react'
import { connection } from 'next/server'
import { readCMSJSON } from '../cms/request'
import { cmsReadTimeout } from '../cms/budget'
import { readSnapshot } from '../cms/snapshot'
import { draftPreviewQuery, withDraftQuery } from '../cms/draft-preview'
import { decodeObject } from '../../server/cms-request'
import { readPublicQuiz } from './feed'
import type { PublicQuiz } from './types'
import type { CmsTag } from '../cms/tags'

type Part = { key?: string; quiz?: string; text?: string }

/** Блок `quiz`: сам квиз и текстовые части, которые читает рендер. */
export type QuizBlockData = {
  quiz: PublicQuiz | null
  /** Заголовок блока из части `quiz.heading`. */
  heading: string
  /** Подпись кнопки отправки из части `quiz.submitLabel`. */
  submitLabel: string
}

function cmsOrigin() {
  return process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
}

function partText(parts: Part[] | null | undefined, key: string) {
  return parts?.find(part => part.key === key)?.text || ''
}

/**
 * Блок `quiz` по ключу: ссылка `quiz.quiz` выбирает запись `quizzes`, заголовок
 * и подпись кнопки приходят частями того же блока.
 *
 * Ключ CMS скрыт на сервере; браузер к CMS не ходит. Опубликованную версию
 * отдаёт тот же feed, что и приём ответов, поэтому черновик и удалённый квиз
 * дают `null`.
 */
export const readQuizBlock = cache(async (): Promise<QuizBlockData> => {
  // Чтение привязано к запросу: без этого страница собралась бы пустой на этапе build.
  await connection()
  const key = process.env.CMS_SITE_API_KEY
  if (!key) return { quiz: null, heading: '', submitLabel: '' }
  const parts = await (async () => {
    const draft = await draftPreviewQuery()
    const read = () => readCMSJSON('content', withDraftQuery(`${cmsOrigin()}/api/blocks/content?key=quiz`, draft), {
      headers: { Authorization: `Bearer ${key}` },
      ...(draft ? { cache: 'no-store' as const } : { next: { revalidate: 30, tags: ['blocks'] satisfies CmsTag[] } }),
      signal: AbortSignal.timeout(cmsReadTimeout('content', 3000)),
    }, data => {
      const { parts } = decodeObject(data)
      return Array.isArray(parts) ? parts as Part[] : null
    })
    return draft ? read().catch(() => null) : readSnapshot('content', 'key:quiz', read, () => null)
  })()
  const heading = partText(parts, 'quiz.heading')
  const submitLabel = partText(parts, 'quiz.submitLabel')
  const slug = parts?.find(part => part.key === 'quiz.quiz')?.quiz
  if (!slug) return { quiz: null, heading, submitLabel }
  const feed = await readPublicQuiz(slug, key)
  return { quiz: 'quiz' in feed ? feed.quiz : null, heading, submitLabel }
})
