import 'server-only'
import { headers } from 'next/headers'
import { DRAFT_TOKEN_HEADER } from '../draft-preview-token'

// Подписанная ссылка черновика кладёт свой токен в заголовок запроса прокси.
// С ним страница читает сохранённую версию блоков, без него — только опубликованную.
export async function draftPreviewQuery(): Promise<string | null> {
  const token = (await headers()).get(DRAFT_TOKEN_HEADER)
  return token ? `draft=1&token=${encodeURIComponent(token)}` : null
}

export function withDraftQuery(url: string, draft: string | null): string {
  return draft ? `${url}${url.includes('?') ? '&' : '?'}${draft}` : url
}
