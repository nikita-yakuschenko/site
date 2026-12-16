import { Suspense } from 'react'
import Image from 'next/image'
import { ProjectPassportConcept } from '../../components/project-passport-concept'
import mortgageBanner from '../../../public/head_bunner.png'
import mobileMortgageBanner from '../../../public/promo/mobile_banner_ipoteka.png'
import { CMSStaticBlock } from '../../components/cms-static-content'
import type { Metadata } from 'next'
import { permanentRedirect } from 'next/navigation'
import { CatalogBoard, type BoardItem } from '../../components/catalog-board'
import { ProjectCard } from '../../components/project-card'
import { SiteChrome } from '../../components/site-chrome'
import { CmsCatalogProvider } from '../../lib/catalog/cms-provider'
import {
  canonicalRedirect,
  facetsOf,
  isEmpty,
  parseFilters,
} from '../../lib/catalog/filters'
import { copy, footerAboutFor } from '../../lib/copy'
import { SITE } from '../../lib/site'
import { catalogOrder } from '../../lib/catalog/order'
import { headers } from 'next/headers'
import { unstable_rethrow } from 'next/navigation'
import { CATALOG_SESSION_HEADER } from '../../lib/catalog/session'
import { catalogDisplayPrice, catalogDisplayPrices } from '../../lib/catalog/display-price'
import { isCMSUnavailable } from '../../server/cms-request'

const catalog = new CmsCatalogProvider()

// A slow CMS must not block the board: an empty list is the same degraded state as no records.
const listCatalog = (query: Parameters<typeof catalog.list>[0]) => catalog.list(query).catch(error => {
  unstable_rethrow(error)
  if (!isCMSUnavailable(error)) throw error
  return { items: [], rest: [] }
})


type Search = Promise<Record<string, string | string[] | undefined>>


export async function generateMetadata({
  searchParams,
}: {
  searchParams: Search
}): Promise<Metadata> {
  const filters = parseFilters(await searchParams)
  return {
    title: copy.catalogProjects,
    description: copy.catalogLead,
    /* Отобранная выдача это тот же каталог под другим углом, а не
       самостоятельная страница. Без canonical поиск индексирует каждую
       комбинацию условий как отдельный документ, и они начинают
       конкурировать между собой. */
    alternates: { canonical: '/catalog' },
    robots: isEmpty(filters) && !filters.sort ? undefined : { index: false, follow: true },
  }
}

/**
 * Список проектов.
 *
 * Условия отбора приходят из адресной строки по схеме, описанной в
 * lib/catalog/filters.ts. Негодные и посторонние параметры не ошибка:
 * страница отвечает редиректом на очищенный адрес.
 *
 * Карточки рендерятся здесь, на сервере, и уходят в CatalogBoard готовыми:
 * раскладкой и избранным занимается он, но сам ProjectCard остаётся
 * серверным.
 */
export default async function CatalogPage({ searchParams }: { searchParams: Search }) {
  const requestHeaders = await headers()
  const sessionSeed = requestHeaders.get(CATALOG_SESSION_HEADER) || 'default'
  const region = requestHeaders.get('x-avgst-region') === 'msk' ? 'msk' : 'nn'
  const all = await listCatalog({ siteCode: SITE.code })
  const facets = facetsOf(all.items.map(project => ({ ...project, priceAmount: catalogDisplayPrice(project, region) })))
  const params = await searchParams
  const filters = parseFilters(params)

  const filterParams = Object.fromEntries(Object.entries(params).filter(([key]) => key !== 'cmsPreview' && key !== 'cmsIndex'))
  const canonical = canonicalRedirect(filterParams, filters)
  if (canonical) {
    const target = new URL(canonical, 'http://localhost')
    for (const key of ['cmsPreview', 'cmsIndex']) if (typeof params[key] === 'string') target.searchParams.set(key, params[key])
    permanentRedirect(`${target.pathname}${target.search}`)
  }

  const { items, rest } = await listCatalog({ siteCode: SITE.code, filters, region })
  const heading = copy.catalogProjects
  const toBoard = (list: typeof items, eagerFirst: boolean): BoardItem[] =>
    list.map((project, index) => ({ id: project.id, hero_product: project.hero_product, areaValue: project.areaValue,
      priceAmount: catalogDisplayPrice(project, region),
      regionalPrices: project.readyHome ? undefined : catalogDisplayPrices(project),
      card: eagerFirst && index < 2
        ? <ProjectCard project={project} priority={index === 0} />
        : <Suspense fallback={null}><ProjectCard project={project} /></Suspense> }))

  return (
    <SiteChrome
      name={SITE.name}
      phone={SITE.contacts.phone}
      email={SITE.contacts.email}
      address={SITE.contacts.address}
      navigation={[...SITE.navigation]}
      overlay={false}
      footer={SITE.footer.legal}
      about={footerAboutFor(SITE.name)}
    >
      <main>
        <CMSStaticBlock cmsBlockKey="PagecatalogSection0" scope={"/catalog"}><section className="section catalog-section">
          <div className="section__inner">
            {/* Заголовок без картинки: человеку и так видно, куда он попал,
                а поиску и скринридеру страница без h1 не годится. */}
            <h1 className="visually-hidden">{heading}</h1>

            <CatalogBoard
              filters={filters}
              facets={facets}
              matched={toBoard(catalogOrder(items, sessionSeed), true)}
              rest={filters.status === 'ready' ? [] : toBoard(rest, items.length === 0)}
              picked={!isEmpty(filters)}
              banner={<ProjectPassportConcept project="" projectSlug="" catalogBanner={<Image src="/head_bunner.png" width={mortgageBanner.width} height={mortgageBanner.height} unoptimized
                alt="Авангард Строй и Сбер. Семейная и IT-ипотека на строительство дома: 3,9% на срок до 30 лет. Получите одобрение до 31 декабря." />} />}
              mobileBanner={<ProjectPassportConcept project="" projectSlug="" catalogBanner={<Image src="/promo/mobile_banner_ipoteka.png" width={mobileMortgageBanner.width} height={mobileMortgageBanner.height} unoptimized
                alt="Авангард Строй и Сбер. Семейная и IT-ипотека на строительство дома: 3,9% на срок до 30 лет. Получите одобрение до 31 декабря." />} />}
            />
          </div>
        </section></CMSStaticBlock>
      </main>
    </SiteChrome>
  )
}
