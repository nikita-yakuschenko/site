import type { Endpoint } from 'payload'
import { activeStaff } from '../access/staff'
import { createDraftPreviewToken, DRAFT_PREVIEW_PATH, DRAFT_PREVIEW_TTL_MS, draftPreviewRoute } from '../../../src/lib/draft-preview-token'

function siteOrigin() {
  return process.env.SITE_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://new.avgst.ru' : 'http://localhost:3000')
}

/**
 * Подписанная ссылка на сохранённый черновик страницы. Ссылку выдаёт только
 * сотрудник CMS: без подписи маршрут предпросмотра не откроется.
 */
export const draftPreviewEndpoint: Endpoint = {
  path: '/draft-preview-link',
  method: 'get',
  handler: async req => {
    if (!(await activeStaff(req))) return Response.json({ error: 'Требуется вход в CMS' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
    const route = draftPreviewRoute(new URL(req.url || '').searchParams.get('route'))
    if (!route) return Response.json({ error: 'Некорректный маршрут' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
    const token = createDraftPreviewToken(route)
    if (!token) return Response.json({ error: 'Предпросмотр черновиков не настроен: нет CMS_PREVIEW_SECRET или CMS_SITE_API_KEY' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    return Response.json({ url: `${siteOrigin()}${DRAFT_PREVIEW_PATH}?token=${token}`, expiresInMs: DRAFT_PREVIEW_TTL_MS }, { headers: { 'Cache-Control': 'no-store' } })
  },
}
