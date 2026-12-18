import { APIError, type Access, type CollectionBeforeOperationHook, type CollectionConfig, type Endpoint, type PayloadRequest } from 'payload'
import { randomBytes } from 'node:crypto'
import { authenticated, contentManager, contentWriter } from '../access/staff'
import { mediaFitResponse } from '../config/media-fit'
import { notifySiteRevalidate } from '../config/revalidate'
import { isNumericId } from './numeric-id'

// Имя без расширения. Пустые название и alt не должны блокировать сохранение.
function labelFromFilename(filename?: string | null) {
  const base = filename?.split(/[/\\]/).pop()?.replace(/\.[^.]+$/, '').trim()
  return base || 'Изображение'
}

// Перезаливка в тот же документ должна давать новый URL: иначе next/image отдаёт
// закэшированную старую картинку до minimumCacheTTL (в Next 16 — 4 часа).
export function uniqueFileName(original: string) {
  const ext = /\.[^./\\]+$/.exec(original)?.[0].toLowerCase() ?? ''
  const base = original.slice(0, original.length - ext.length).replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase()
  return `${base || 'file'}-${Date.now().toString(36)}-${randomBytes(2).toString('hex')}${ext}`
}

const JPEG_START = Buffer.from([0xff, 0xd8, 0xff])
const JPEG_SCAN = Buffer.from([0xff, 0xda])
const JPEG_END = Buffer.from([0xff, 0xd9])
const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PNG_IEND = Buffer.from('0000000049454e44ae426082', 'hex')

// Multipart parsing accepts any bytes: a file cut mid-upload only fails later inside sharp
// ("VipsJpeg: premature end of JPEG image"), where Payload turns every sharp error into the generic
// «Возникла проблема при загрузке файла». Cheap end-marker check gives the caller the real reason.
// shortcut: JPEG/PNG/WebP only; other formats keep Payload's generic error.
export function isTruncatedImage(data: Buffer): boolean {
  if (data.subarray(0, 3).equals(JPEG_START)) {
    const scan = data.indexOf(JPEG_SCAN)
    // FFD9 can only be the end of the image after the first scan starts; an EXIF thumbnail has its own.
    return data.indexOf(JPEG_END, scan === -1 ? 0 : scan) === -1
  }
  if (data.subarray(0, 8).equals(PNG_START)) return data.indexOf(PNG_IEND) === -1
  if (data.length >= 12 && data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
    return data.readUInt32LE(4) + 8 > data.length
  }
  return false
}

function uploadSizeLabel(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} КБ`
    : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`
}

// Каждая анонимная картинка иначе перечитывает все проекты и исчерпывает пул подключений.
const PUBLIC_MEDIA_TTL_MS = 10_000
let publicMediaCache: { expires: number; ids: Promise<number[]> } | null = null

function publicMediaIds(req: PayloadRequest): Promise<number[]> {
  const now = Date.now()
  if (!publicMediaCache || publicMediaCache.expires < now) {
    const ids = loadPublicMediaIds(req)
    const cache = { expires: now + PUBLIC_MEDIA_TTL_MS, ids }
    publicMediaCache = cache
    ids.catch(() => { if (publicMediaCache === cache) publicMediaCache = null })
    return cache.ids
  }
  return publicMediaCache.ids
}

export function clearPublicMediaCache() {
  publicMediaCache = null
}

// Only images actually used by connected public blocks are readable anonymously.
const readMedia: Access = async ({ req }) => {
  if (await authenticated({ req })) return true
  const ids = await publicMediaIds(req)
  return ids.length ? { id: { in: ids } } : false
}

async function loadPublicMediaIds(req: PayloadRequest): Promise<number[]> {
  const projects = await req.payload.find({
    collection: 'projects', overrideAccess: true, depth: 0, pagination: false,
    // depth: 0 намеренно: здесь собираются id связанных картинок для фильтра
    // публичного списка media. URL не отдаётся, поэтому раскрывать связь не нужно.
    where: { and: [{ _status: { equals: 'published' } }, { or: [{ heroContentSource: { equals: 'database' } }, { exteriorsContentSource: { equals: 'database' } }, { interiorsContentSource: { equals: 'database' } }, { builtContentSource: { equals: 'database' } }, { plansContentSource: { equals: 'database' } }, { 'about.imageMedia': { exists: true } }, { 'floorPlans.imageMedia': { exists: true } }] }] },
    select: { heroContentSource: true, exteriorsContentSource: true, interiorsContentSource: true, builtContentSource: true, plansContentSource: true, plans: true, desktopImage: true, mobileImage: true, exteriors: true, interiors: true, built: true, about: true, floorPlans: true },
  })
  const projectMedia = projects.docs.flatMap(project => [
    ...(project.heroContentSource === 'database' ? [project.desktopImage, project.mobileImage] : []),
    ...(project.exteriorsContentSource === 'database' ? (project.exteriors || []).map(row => row.photo) : []),
    ...(project.interiorsContentSource === 'database' ? (project.interiors || []).map(row => row.photo) : []),
    ...(project.plansContentSource === 'database' ? (project.plans || []).flatMap(variant => (variant.floors || []).map(floor => floor.photo)) : []),
    ...(project.builtContentSource === 'database' ? (project.built || []).map(row => row.photo) : []),
    ...(project.about || []).map(row => row.imageMedia),
    ...(project.floorPlans || []).map(row => row.imageMedia),
  ])
  const stories = await req.payload.find({
    collection: 'stories', overrideAccess: true, depth: 0, pagination: false,
    where: { _status: { equals: 'published' } },
    select: { media: true, relatedCard: true, cover: true },
  })
  const storyMedia = stories.docs.flatMap(story => [
    ...(story.media || []).flatMap(row => [row.photo, row.videoFile]),
    story.relatedCard?.image,
    story.cover,
  ])
  const blocks = await req.payload.find({ collection: 'blocks', overrideAccess: true, depth: 0, pagination: false, select: { parts: true } })
  const blockMedia = blocks.docs.flatMap(block => (block.parts || []).flatMap(part => [part.image, part.imageMobile]))
  return [...projectMedia, ...storyMedia, ...blockMedia].filter((id): id is number => typeof id === 'number')
}

function mediaFitEndpoint(directory: string): Endpoint {
  return {
    path: '/fit/:width/:filename',
    method: 'get',
    handler: req => mediaFitResponse(directory, String(req.routeParams?.width ?? ''), String(req.routeParams?.filename ?? '')),
  }
}

// Payload перед SQL превращает строку из where[id] в число: для `in` — parseFloat,
// для остальных операторов — Number. Строка из 87 склеенных без разделителей id
// («104…132») становится числом 1.04e+86, уходит в Postgres строкой «1.04e+86»,
// и запрос падает с «invalid input syntax for type integer». id из пути
// /api/media/:id проверяет общий хук requireNumericId (numeric-id.ts), здесь
// закрываем такой же where[id] в списке.
const MEDIA_ID_OPERATORS = new Set(['equals', 'not_equals', 'in', 'not_in', 'greater_than', 'greater_than_equal', 'less_than', 'less_than_equal', 'like', 'not_like'])

function assertMediaId(value: unknown) {
  // Payload режет строку по запятой: where[id][in]=7,8 — обычная запись списка.
  const values = Array.isArray(value) ? value : typeof value === 'string' && value.includes(',') ? value.split(',') : [value]
  if (!values.every(isNumericId)) throw new APIError('Некорректный id медиафайла', 400)
}

function assertMediaIdFilter(where: unknown): void {
  if (Array.isArray(where)) {
    where.forEach(assertMediaIdFilter)
    return
  }
  if (!where || typeof where !== 'object') return
  for (const [key, value] of Object.entries(where as Record<string, unknown>)) {
    if (key === 'id' && value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [operator, condition] of Object.entries(value as Record<string, unknown>)) {
        if (MEDIA_ID_OPERATORS.has(operator)) assertMediaId(condition)
      }
      continue
    }
    assertMediaIdFilter(value)
  }
}

// Анонимный REST-список отдаёт только поля для показа и не больше 100 записей
// на страницу / 1000 суммарно. Совместимый режим полного списка остаётся у
// staff: авторизованный REST и Local API проходят без этих ограничений.
export const PUBLIC_MEDIA_PAGE_DEFAULT = 24
export const PUBLIC_MEDIA_PAGE_MAX = 100
export const PUBLIC_MEDIA_TOTAL_MAX = 1000
// Payload строит url из filename: без filename в select ссылка на файл пустая.
const publicMediaFields = { id: true, url: true, filename: true, width: true, height: true, mimeType: true, alt: true }

export const restrictPublicMediaList: CollectionBeforeOperationHook = ({ args, operation, overrideAccess, req }) => {
  if (operation === 'read') assertMediaIdFilter((args as { where?: unknown }).where)
  // findByID приходит сюда с той же операцией read, но без limit/page — его не трогаем.
  if (overrideAccess || operation !== 'read' || req.user || req.payloadAPI !== 'REST' || !('limit' in args)) return args
  const requestedLimit = typeof args.limit === 'number' && args.limit > 0 ? args.limit : PUBLIC_MEDIA_PAGE_DEFAULT
  const limit = Math.max(1, Math.min(requestedLimit, PUBLIC_MEDIA_PAGE_MAX))
  const requestedPage = typeof args.page === 'number' && args.page > 0 ? args.page : 1
  const page = Math.min(Math.max(1, requestedPage), Math.ceil(PUBLIC_MEDIA_TOTAL_MAX / limit))
  return { ...args, limit, page, pagination: true, select: publicMediaFields }
}

export function createMedia({ directory, uploadsEnabled }: { directory: string; uploadsEnabled: boolean }): CollectionConfig {
  return {
    slug: 'media',
    labels: { singular: 'Медиафайл', plural: 'Медиафайлы' },
    admin: { useAsTitle: 'title', components: { afterListTable: ['./components/admin/CollectionEmptyState#MediaEmptyState'] } },
    timestamps: true,
    access: {
      read: readMedia,
      create: uploadsEnabled ? contentWriter : () => false,
      update: uploadsEnabled ? contentWriter : () => false,
      delete: uploadsEnabled ? contentManager : () => false,
    },
    endpoints: [mediaFitEndpoint(directory)],
    upload: {
      staticDir: directory,
      mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm', 'video/quicktime'],
      formatOptions: { format: 'webp', options: { quality: 80 } },
      imageSizes: [{ name: 'thumbnail', width: 320, height: 320, position: 'centre', formatOptions: { format: 'webp', options: { quality: 80 } } }],
      adminThumbnail: 'thumbnail',
    },
    hooks: {
      beforeOperation: [({ operation, req }) => {
        if ((operation !== 'create' && operation !== 'update') || !req.file) return
        if (isTruncatedImage(req.file.data)) {
          const received = req.file.data.length
          req.payload.logger.warn(`media upload truncated: ${req.file.name}, received ${received} bytes, content-length ${req.headers.get('content-length') ?? 'none'}`)
          throw new APIError(`Файл «${req.file.name}» пришёл не целиком (${uploadSizeLabel(received)}): загрузка прервалась. Попробуйте загрузить его ещё раз.`, 400)
        }
        // Название и alt по умолчанию берут исходное имя, а не имя с меткой времени.
        req.context.mediaOriginalName = req.file.name
        req.file.name = uniqueFileName(req.file.name)
      }, restrictPublicMediaList],
      afterChange: [() => { notifySiteRevalidate(['projects', 'blocks', 'stories']) }],
      afterDelete: [() => { notifySiteRevalidate(['projects', 'blocks', 'stories']) }],
      beforeValidate: [({ data, req }) => {
        if (!data) return data
        const original = typeof req.context.mediaOriginalName === 'string' ? req.context.mediaOriginalName : req.file?.name
        const label = labelFromFilename(typeof data.filename === 'string' ? data.filename : original)
        if (!data.title?.trim()) data.title = label
        if (!data.alt?.trim()) data.alt = data.title
        return data
      }],
    },
    fields: [
      { name: 'alt', type: 'text', label: 'Альтернативный текст', admin: { description: 'Если пусто, подставится имя файла.' } },
      { name: 'title', type: 'text', label: 'Название', admin: { description: 'Если пусто, подставится имя файла.' } },
      { name: 'description', type: 'textarea', label: 'Описание' },
    ],
  }
}
