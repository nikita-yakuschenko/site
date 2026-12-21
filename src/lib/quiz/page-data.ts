import 'server-only'
import { cache } from 'react'
import { connection } from 'next/server'
import { readCMSJSON } from '../cms/request'
import { cmsReadTimeout } from '../cms/budget'
import { readSnapshot } from '../cms/snapshot'
import { decodeObject } from '../../server/cms-request'
import { readPublicQuiz } from './feed'
import type { PublicQuiz } from './types'
import type { CmsTag } from '../cms/tags'

type Part = { key?: string; quiz?: string }

function cmsOrigin() {
  return process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
}

/**
 * Квиз для страницы: блок `quiz` ссылается на запись `quizzes`, страница
 * отдаёт готовые данные в своём ответе.
 *
 * Ссылку читаем из части `quiz.quiz` блока, сам квиз — опубликованной
 * версией через тот же feed, что и приём ответов, поэтому черновик и
 * удалённый квиз дают `null`. Ключ скрыт на сервере; браузер к CMS не ходит.
 */
export const readQuizForPage = cache(async (): Promise<PublicQuiz | null> => {
  // Чтение привязано к запросу: без этого страница собралась бы пустой на этапе build.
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
