// Existing project addresses at the time of the site migration.
const projects = new Set(['barhhouse-73', 'barnhouse-115', 'barnhouse-129', 'barnhouse-134', 'barnhouse-138', 'barnhouse-76', 'barnhouse-86', 'barnhouse-90', 'barnhouse-96', 'barnhouse-98', 'barnhuose-82', 'barnouse-122', 'cube-100', 'duplex-173', 'ekohouse-120', 'ekohouse-128', 'ekohouse-132', 'ekohouse-184', 'finlyandiya-149', 'frame-59', 'frame-60', 'kamelot-101', 'kamelot-124', 'norvegiya-115', 'norvegiya-132', 'norvegiya-132-gremyachki', 'norvegiya-92', 'scandi-90', 'shvedskii-121', 'shvedskii-124', 'shvedskii-130', 'shvedskii-135', 'shvedskii-142', 'shvedskii-150', 'shvedskii-161', 'uzorye-115', 'uzorye-122', 'uzorye-132'])

// Old blog articles migrated into the journal: /articles/tpost/<hash>-<slug> → /journal/<slug>.
// Only the slugs that exist in the archive are listed; the rest keep the old-site fallback.
export const legacyJournalSlugs = new Set(['4-laifhaka-kotorie-pomogut-vam-sdelat-in', '5-realnih-prichin-vibrat-karkasnii-dom', '6-prichin-zadumatsya-o-stroitelstve-doma', 'chto-takoe-karkasnii-dom-prostimi-slovam', 'chto-takoe-tehnologiya-prefab', 'chto-zhdet-rinok-izhs', 'derevyannie-fermi-dlya-krovli-preimusche', 'dom-s-zavoda-vs-novostroika', 'domokomplekti-populyarnie-voprosi', 'ekonomiya-na-stroitelstve-stoit-li-stroi', 'eskrou-scheta-v-izhs-pochemu-eto-vazhno', 'etapi-zalivki-lentochnogo-fundamenta', 'kak-oformit-uchastok-pered-domom', 'kak-podobrat-mebel-dlya-kuhni-gostinoi-3', 'kak-pravilno-obrabativat-derevyannii-dom', 'kak-vibrat-proekt-karkasnogo-doma-v-2025', 'kak-za-1-den-sobiraetsya-panelno-karkasn', 'kakaya-otdelka-luchshe-dlya-karkasnogo-d', 'kakie-komnati-pomimo-spalen-sdelat-v-dom', 'kakoi-uteplitel-luchshe-dlya-karkasnogo', 'karkasnii-dom-dlya-pozhilih-roditelei-pl', 'karkasnii-dom-ili-kirpichnii-chto-luchsh', 'karkasnii-dom-s-garazhom-stoit-li-perepl', 'komplektatsiya-doma-kak-vibrat-optimalni', 'kuhnya-gostinaya-v-karkasnom-dome-idei-p', 'modulnie-i-karkasnie-doma-v-chyom-raznit', 'mostiki-holoda-chto-eto-i-kak-izbezhat-i', 'mozhno-li-kupit-dachu-v-ipoteku', 'mozhno-li-prodat-karkasnii-dom-dorozhe-c', 'mozhno-li-stroit-dom-zimoi', 'nuzhno-li-razreshenie-na-stroitelstvo-ka', 'obustroistvo-uchastka-10-sotok-praktichn', 'perevozka-modulnogo-doma-nadyozhnoe-resh', 'pilomaterial-kamernoi-sushki-kachestvo-p', 'pochemu-nam-doveryayut-10-faktov-o-kompa', 'pochemu-obichnie-doma-okazivayutsya-sami', 'pochemu-sotrudnichat-so-stroitelnoi-komp', 'pochemu-vistavochnii-dom-mi-pokazivaem-s', 'programma-subsidirovaniya-s-avangard-str', 'skandi-loft-ili-minimalizm-opredelyaemsy', 'skolko-sluzhit-karkasnii-dom-podrobnii-r', 'skolko-vremeni-stroitsya-karkasnii-dom', 'uchastki-v-poselkah-s-infrastrukturoi', 'ustanovka-modulnogo-doma-pod-klyuch-v-ni', 'vistavka-domov-maloetazhnaya-strana', 'zavod-domokomplektov-avangard-stroi-v-ni'])

export function legacyRedirect(source: URL): { url: URL; status: 301 | 307 | 308 } | null {
  const path = source.pathname.replace(/\/+$/, '')
  const url = new URL(source)
  const journalSlug = /^\/articles\/tpost\/[a-z0-9]{10}-([a-z0-9-]+)$/.exec(path)?.[1]
  if (journalSlug && legacyJournalSlugs.has(journalSlug)) {
    url.pathname = `/journal/${journalSlug}`
    return { url, status: 301 }
  }
  if (path === '/articles' || path.startsWith('/articles/') || path === '/tpost' || path.startsWith('/tpost/')) {
    url.protocol = 'https:'
    url.host = 'old.avgst.ru'
    url.port = ''
    return { url, status: 307 }
  }
  const section = /^\/catalog\/(modulnye-doma|panelno-karkasnye-doma)(?:\/(.*))?$/.exec(path)
  if (section) {
    const product = /^product\/([^/]+)$/.exec(section[2] || '')
    const slug = product?.[1]
    const target = slug && (projects.has(slug) ? slug : null)
    if (target) url.pathname = `/catalog/${target}`
    else {
      url.pathname = '/catalog'
      url.searchParams.set('tech', section[1] === 'modulnye-doma' ? 'modular' : 'panel')
    }
  } else if (path === '/catalog/doma') {
    url.pathname = '/catalog'
    const query = [...url.searchParams].find(([key]) => /^tfc_query\[/.test(key))?.[1]
    if (query) url.searchParams.set('q', query)
  } else if (/^\/catalog\/dachi(?:\/page\/\d+)?$/.test(path)) {
    url.pathname = '/catalog'
    url.searchParams.delete('param1')
    url.searchParams.delete('param2')
    url.searchParams.delete('other')
    url.hash = ''
  } else if (path === '/catalog/barnkhaus') {
    url.pathname = '/catalog'
    url.searchParams.set('series', 'barn')
  } else if (path === '/catalog/karkasnye-doma' || path.startsWith('/catalog/karkasnye-doma/')) {
    url.pathname = '/catalog'
    url.searchParams.set('tech', 'panel')
  }
  else return null
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith('tfc_')) url.searchParams.delete(key)
  }
  return { url, status: 308 }
}
