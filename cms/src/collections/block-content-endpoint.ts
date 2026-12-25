import type { Endpoint } from 'payload'
import { authorizeSiteRequest } from './project-hero-endpoint'
import { logBlockContentCacheAccess, readBlockContent, type BlockContentRead, type BlockContentValue } from './block-content-cache'
import { readDraftPreviewToken } from '../../../src/lib/draft-preview-token'

type MediaValue = { url?: string | null } | string | number | null | undefined
type BlockDefaults = { contentBinding?: string; contentScope?: string; contentGallery?: boolean } | null
type SiteBlock = {
  key?: string | null
  scope: string
  gallery: boolean
  parts: { key: string; title: string; text: string; textMore: string; href: string; image: string; originalImage: string; quiz?: string }[]
}

function mediaURL(image: MediaValue) {
  if (!image || typeof image !== 'object' || !image.url) return ''
  return new URL(image.url, process.env.CMS_PUBLIC_URL || 'http://localhost:3001').href
}

function formKey(form: unknown) {
  if (!form || typeof form !== 'object' || !('key' in form)) return ''
  return typeof form.key === 'string' ? form.key : ''
}

function quizSlug(quiz: unknown) {
  if (!quiz || typeof quiz !== 'object' || !('slug' in quiz)) return ''
  return typeof quiz.slug === 'string' ? quiz.slug : ''
}

// The public site reads saved block copy. The admin API stays staff-only.
export const blockContentEndpoint: Endpoint = {
  path: '/content', method: 'get', handler: async req => {
    const startedAt = performance.now()
    const denied = authorizeSiteRequest(req)
    if (denied) return denied
    const params = new URL(req.url || '').searchParams
    const all = params.get('all') === '1'
    const route = params.get('route') || ''
    const key = params.get('key') || ''
    if (!all && !/^[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*$/.test(key)) return Response.json({ error: 'Некорректный ключ' }, { status: 400 })
    // Сохранённые черновики отдаются только по подписанной ссылке предпросмотра:
    // обычный запрос, даже с ключом сайта, видит лишь опубликованное.
    const draft = params.get('draft') === '1'
    const draftTarget = draft ? readDraftPreviewToken(params.get('token') || '') : null
    if (draft && !draftTarget) return Response.json({ error: 'Ссылка предпросмотра недействительна или устарела' }, { status: 401 })
    if (draftTarget && all && route && draftTarget.route !== route) return Response.json({ error: 'Ссылка предпросмотра выдана для другой страницы' }, { status: 401 })
    const draftOption = draft ? { draft: true as const } : {}

    // false переводит select Payload в режим исключения, и явные true рядом с ним перестают
    // включать поля. Поэтому здесь только то, что в ответ не попадает: без этого адаптер
    // читает из Postgres все массивы configurationTemplates.
    const findBlocks = () => req.payload.find({ collection: 'blocks', pagination: false, depth: 1, overrideAccess: true, req, ...draftOption, select: { configurationTemplates: false, forms: false } })

    // Общий ответ без scope один на все маршруты; scope-блоки читаются отдельным ключом.
    const buildCommon = async () => {
      const result = await findBlocks()
      const blocks: SiteBlock[] = []
      const scopes = new Set<string>()
      for (const block of result.docs) {
        const defaults = block.defaults as BlockDefaults
        if (defaults?.contentBinding !== 'react') continue
        const scope = defaults.contentScope || ''
        if (scope) scopes.add(scope)
        else blocks.push(siteBlock(block))
      }
      return { body: JSON.stringify({ blocks }), scopes: [...scopes] }
    }
    const buildScope = async (scope: string) => {
      const result = await findBlocks()
      const blocks = result.docs
        .filter(block => {
          const defaults = block.defaults as BlockDefaults
          return defaults?.contentBinding === 'react' && defaults.contentScope === scope
        })
        .map(siteBlock)
      return { body: JSON.stringify({ blocks }) }
    }
    const buildKey = async () => {
      const result = await req.payload.find({ collection: 'blocks', where: { key: { equals: key } }, limit: 1, depth: 1, overrideAccess: true, req, ...draftOption })
      const parts = (result.docs[0]?.parts || []).map(part => ({
        key: part.key,
        title: part.title || '',
        text: part.text || '',
        textMore: part.textMore || '',
        href: part.href || '',
        action: part.action === 'link' ? 'link' : part.action === 'form' ? 'form' : '',
        url: part.link || '',
        form: formKey(part.form),
        quiz: quizSlug(part.quiz),
        image: mediaURL(part.image),
        imageMobile: mediaURL(part.imageMobile),
      }))
      return { body: JSON.stringify({ parts }) }
    }

    // Кэш держит только опубликованные ответы: черновик собирается заново на каждую ссылку.
    const readContent = draft
      ? async (cacheKey: string, build: () => Promise<BlockContentValue>): Promise<BlockContentRead> => {
        const value = await build()
        return { key: cacheKey, ...value, bytes: Buffer.byteLength(value.body), hit: false }
      }
      : readBlockContent

    const reads: BlockContentRead[] = []
    let body: string
    if (all) {
      const common = await readContent('route:common', buildCommon)
      reads.push(common)
      const scopes = route ? (common.scopes?.includes(route) ? [route] : []) : (common.scopes || [])
      const scoped = await Promise.all(scopes.map(scope => readContent(`route:${scope}`, () => buildScope(scope))))
      reads.push(...scoped)
      body = mergeBlocks([common.body, ...scoped.map(read => read.body)])
    } else {
      const cached = await readContent(`key:${key}`, buildKey)
      reads.push(cached)
      body = cached.body
    }

    const response = new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
    // durMs — всё обращение, поэтому у общего и scope-чтения одного запроса он одинаковый.
    const durMs = Math.round(performance.now() - startedAt)
    for (const read of reads) logBlockContentCacheAccess({ key: read.key, hit: read.hit, bytes: read.bytes, buildMs: read.buildMs, durMs })
    return response
  },
}

function siteBlock(block: { key?: string | null; defaults?: unknown; parts?: { key: string; title?: string | null; text?: string | null; textMore?: string | null; href?: string | null; image?: MediaValue; quiz?: unknown }[] | null }): SiteBlock {
  const defaults = block.defaults as BlockDefaults
  const isQuiz = block.key === 'quiz'
  return {
    key: block.key,
    scope: defaults?.contentScope || '',
    gallery: defaults?.contentGallery === true,
    // Тексты квиза живут не в частях страницы, а в записи «Квизы»: блоку нужны
    // заголовок, описание и слаг, поэтому его части отдаются целиком.
    parts: (block.parts || []).filter(part => part.key.includes('.content.') || isQuiz).map(part => {
      const person = part.key.endsWith('.person')
      const quiz = quizSlug(part.quiz)
      return {
        key: part.key, title: part.title || '', text: part.text ?? '', textMore: part.textMore ?? '', href: part.href ?? '',
        image: mediaURL(part.image) || (person ? '' : part.textMore) || '', originalImage: person ? '' : (part.textMore || ''),
        ...(quiz ? { quiz } : {}),
      }
    }),
  }
}

// {"blocks":[...]} without parsing: the wrapper is ours, so only the brackets move.
function mergeBlocks(bodies: string[]) {
  const inner = bodies.map(body => body.slice('{"blocks":['.length, -']}'.length)).filter(Boolean)
  return `{"blocks":[${inner.join(',')}]}`
}
