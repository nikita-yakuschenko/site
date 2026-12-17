import { isOldBlogArticle } from './legacy-journal-redirects'

// Existing project addresses at the time of the site migration.
const projects = new Set(['barhhouse-73', 'barnhouse-115', 'barnhouse-129', 'barnhouse-134', 'barnhouse-138', 'barnhouse-76', 'barnhouse-86', 'barnhouse-90', 'barnhouse-96', 'barnhouse-98', 'barnhuose-82', 'barnouse-122', 'cube-100', 'duplex-173', 'ekohouse-120', 'ekohouse-128', 'ekohouse-132', 'ekohouse-184', 'finlyandiya-149', 'frame-59', 'frame-60', 'kamelot-101', 'kamelot-124', 'norvegiya-115', 'norvegiya-132', 'norvegiya-132-gremyachki', 'norvegiya-92', 'scandi-90', 'shvedskii-121', 'shvedskii-124', 'shvedskii-130', 'shvedskii-135', 'shvedskii-142', 'shvedskii-150', 'shvedskii-161', 'uzorye-115', 'uzorye-122', 'uzorye-132'])

/* Разделы старого каталога вели в отбор, а отбор закрыт noindex: робот не
   находит целевой страницы. Поэтому ведём на чистый /catalog, без параметров
   фильтра. Отбор проектов с префиксом pkd- остался от прежней нумерации. */
export function legacyRedirect(source: URL): { url: URL; status: 301 | 307 } | null {
  const path = source.pathname.replace(/\/+$/, '') || '/'
  const url = new URL(source)
  // Статьи старого блога разбирает legacyJournalRedirect; не найденный там слаг
  // отдаёт 404 сайта, а не 307 на мёртвые страницы old.avgst.ru.
  if (!isOldBlogArticle(path) && (path === '/articles' || path.startsWith('/articles/') || path === '/tpost' || path.startsWith('/tpost/'))) {
    url.protocol = 'https:'
    url.host = 'old.avgst.ru'
    url.port = ''
    return { url, status: 307 }
  }
  if (path === '/' && /^(dachi|doma)$/.test(url.searchParams.get('cat') ?? '')) {
    url.pathname = '/catalog'
    url.searchParams.delete('cat')
  } else if (/^\/catalog\/pkd-([a-z0-9]+(?:-[a-z0-9]+)*)$/.test(path)) {
    url.pathname = path.replace('/catalog/pkd-', '/catalog/')
  } else if (/^\/catalog\/(?:modulnye-doma|panelno-karkasnye-doma|karkasnye-doma)(?:\/|$)/.test(path) || path === '/catalog/doma' || /^\/catalog\/dachi(?:\/page\/\d+)?$/.test(path) || path === '/catalog/barnkhaus') {
    const product = /^\/catalog\/(?:modulnye-doma|panelno-karkasnye-doma)\/product\/([^/]+)$/.exec(path)
    const slug = product?.[1]
    url.pathname = slug && projects.has(slug) ? `/catalog/${slug}` : '/catalog'
    for (const name of ['param1', 'param2', 'other']) url.searchParams.delete(name)
    url.hash = ''
  }
  else return null
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith('tfc_')) url.searchParams.delete(key)
  }
  return { url, status: 301 }
}
