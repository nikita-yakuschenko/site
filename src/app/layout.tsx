import { countCollectionProjects } from '../lib/catalog/collection'
import { Suspense, type ReactNode } from 'react'
import type { Metadata, Viewport } from 'next'
import { cookies, headers } from 'next/headers'
import { GeistSans } from 'geist/font/sans'
import { ConsentShell } from '../consent/ConsentShell'
import { YandexMetrica } from '../components/yandex-metrica'
import { RoistatCounter } from '../components/roistat-counter'
import { VK_PIXEL_ID } from '../lib/vk-pixel'
import { VkPixel } from '../components/vk-pixel'
import { avitoPixelBootstrap } from '../components/avito-pixel'
import { RoistatPhoneProvider } from '../components/tracked-phone'
import { CMSPreviewBridge } from '../components/cms-preview-bridge'
import { CMSContentProvider } from '../components/cms-content'
import { CatalogAvailabilityProvider } from '../components/catalog-availability'
import { CmsCatalogProvider } from '../lib/catalog/cms-provider'
import { SITE, phoneForHost } from '../lib/site'
import { readCMSContent } from '../lib/cms/content'
import { parseConsent } from '../consent/storage'
import {
  CONSENT_COOKIE,
  CONSENT_VERSION,
  isConsentDecided,
} from '../consent/types'
import { RegionBootstrap } from '../components/region-bootstrap'
import { SitePhoneProvider } from '../components/site-phone'
import { ContactRail } from '../components/contact-rail'
import { PassportPaceNotice } from '../components/passport-pace-notice'
import { activeMessengerLinks } from '../lib/active-messengers'
import { copy } from '../lib/copy'
import { OG_LOCALE } from '../lib/locale'
import { regionByCode, REGION_COOKIE } from '../lib/regions'
import { activeRoistatProjectId } from '../lib/roistat'
import { regionFromSiteHost } from '../lib/region-traffic'
import { activeMetricaCounterId } from '../lib/yandex'
import { metricaBootstrapScript } from '../lib/metrica-snippet'
import { isCMSUnavailable } from '../server/cms-request'
import { unstable_rethrow } from 'next/navigation'
import { searchOrigin } from '../server/search-origin'
import './styles.css'
import './floating-field.css'

const metadata: Metadata = {
  title: { default: copy.seoTitle, template: '%s | Авангард Строй' },
  description: copy.seoDescription,
  icons: {
    icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }],
    shortcut: '/favicon.svg',
  },
  openGraph: {
    locale: OG_LOCALE,
    title: copy.seoTitle,
    description: copy.seoDescription,
    url: '/',
    siteName: SITE.name,
    images: [{ url: 'https://avgst.ru/img/og.jpg', width: 1200, height: 630, alt: 'Дом Авангард Строй' }],
  },
  twitter: { card: 'summary_large_image', images: ['https://avgst.ru/img/og.jpg'] },
  robots: { index: true, follow: true },
}

export async function generateMetadata(): Promise<Metadata> {
  const origin = await searchOrigin()
  return { ...metadata, metadataBase: new URL(origin) }
}

function organization(telephone: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE.name,
    url: 'https://avgst.ru',
    telephone,
    email: SITE.contacts.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: SITE.contacts.address,
      addressLocality: copy.regionNn,
      addressCountry: 'RU',
    },
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies()
  const requestHeaders = await headers()
  const siteRegion = regionFromSiteHost(requestHeaders.get('host'))
  // Телефон — по домену запроса, не по региону из cookie: одна сборка, два хоста.
  const sitePhone = phoneForHost(requestHeaders.get('host'))
  const region = regionByCode(requestHeaders.get('x-avgst-region') ?? jar.get(REGION_COOKIE)?.value).code
  const raw = jar.get(CONSENT_COOKIE)?.value
  const parsed = parseConsent(raw)
  /* Версия проверяется здесь, а не на клиенте. Устаревшее согласие
     считается неданным, и баннер спросит заново. Раньше это делал эффект
     провайдера, и ему приходилось переписывать состояние уже после
     отрисовки, хотя кука прочитана прямо тут. */
  // The shell remains available during a catalog outage; catalog pages surface their own error.
  const catalogAvailability = new CmsCatalogProvider().list({ siteCode: SITE.code }).then(result => result.items).catch(error => {
    unstable_rethrow(error)
    if (!isCMSUnavailable(error)) throw error
    return []
  })
  const [counter, roistatProjectId, content, catalogItems, messengerLinks] = await Promise.all([
    activeMetricaCounterId(siteRegion), activeRoistatProjectId(), readCMSContent(), catalogAvailability, activeMessengerLinks(),
  ])
  const collections = ['modular', 'panel', 'barn', 'aframe'].filter(token => countCollectionProjects(catalogItems, token) > 0)
  const readyHouses = catalogItems.some(item => Boolean(item.readyHome))

  const fresh = parsed && parsed.version === CONSENT_VERSION ? parsed : null
  const initialState = fresh && isConsentDecided(fresh) ? fresh : null

  return (
    <html lang="ru-RU" className={GeistSans.variable} suppressHydrationWarning>
      <head>
        {siteRegion && (
          <meta name="google-site-verification" content="gkl-jqhX7Kr2lVNMTCuoY2HXfqwQ1BriLClH-kWGlXo" />
        )}
        {siteRegion === 'msk' && (
          <meta name="yandex-verification" content="9a59a9b1ba8ea000" />
        )}
        <link rel="preconnect" href="https://cloud.roistat.com" />
        <link rel="preconnect" href="https://mc.yandex.ru" />
        <script async src="https://one2click.ru/t.js" data-site="o2cdb0f742c97" />
        {siteRegion === 'nn' && <script dangerouslySetInnerHTML={{ __html: avitoPixelBootstrap }} />}
        {/* Метрика до body: на /catalog HTML большой, и клиентский init
            после {children} доезжал поздно — проверка и ранние отказы
            не видели счётчик. Номер только с сервера (не NEXT_PUBLIC_*). */}
        {counter ? (
          <script
            dangerouslySetInnerHTML={{ __html: metricaBootstrapScript(counter) }}
          />
        ) : null}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organization(sitePhone)).replace(/</g, '\\u003c') }}
        />
      </head>
      <body suppressHydrationWarning>
        {siteRegion === 'nn' && (
          <noscript>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://www.avito.st/static/ims/235e1f90-308c-4bf5-91a3-07239fde0f2f_ai_icon_common_12x16.png"
              style={{ position: 'absolute', left: '-9999px' }}
              alt="Avito Pixel"
            />
          </noscript>
        )}
        {/* Пиксель и SPA-hit сразу в начале body — не после каталога. */}
        {counter ? (
          <div hidden aria-hidden="true" style={{ display: 'none' }} data-analytics-fallback="yandex"><noscript>
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://mc.yandex.ru/watch/${counter}`}
                style={{ position: 'absolute', left: '-9999px' }}
                alt=""
              />
            </div>
          </noscript></div>
        ) : null}
        {counter ? (
          <Suspense fallback={null}>
            <YandexMetrica counter={counter} />
          </Suspense>
        ) : null}
        <Suspense fallback={null}><VkPixel /></Suspense>
        <div hidden aria-hidden="true" style={{ display: 'none' }} data-analytics-fallback="vk"><noscript><div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://top-fwz1.mail.ru/counter?id=${VK_PIXEL_ID};js=na`} style={{ position: 'absolute', left: '-9999px' }} alt="Top.Mail.Ru" />
        </div></noscript></div>
        {roistatProjectId ? <RoistatCounter projectId={roistatProjectId} region={siteRegion === 'msk' ? 'msk' : 'nn'} /> : null}
        <CMSContentProvider records={content}><RoistatPhoneProvider initialData={jar.get('roistat_visit') && jar.get('roistat_call_tracking')?.value !== '0' ? jar.get('roistat_phone_script_data')?.value || '' : ''}><CatalogAvailabilityProvider readyHouses={readyHouses} collections={collections}><ConsentShell initialState={initialState}><SitePhoneProvider phone={sitePhone}><RegionBootstrap region={region}>{children}<ContactRail links={messengerLinks} /><PassportPaceNotice /></RegionBootstrap></SitePhoneProvider></ConsentShell></CatalogAvailabilityProvider></RoistatPhoneProvider></CMSContentProvider>
        <CMSPreviewBridge />
      </body>
    </html>
  )
}
