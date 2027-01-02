import { copy } from './copy'
import { regionFromSiteHost } from './region-traffic'

/**
 * Описание корпоративного сайта.
 *
 * На ветке main эти данные лежат в коллекции Sites и приезжают из Payload по
 * имени хоста. Здесь они заданы статически — ровно теми значениями, которыми
 * их создаёт сид. Источник подменяется на CMS в AV4-10, потребители данных
 * (SiteChrome, BlockRenderer) при этом не меняются.
 */
export const SITE = {
  id: 'corporate',
  name: 'Авангард Строй',
  code: 'corporate',
  contacts: {
    /** Базовые номера до подмены Roistat: НН и МСК (как на msk.avgst.ru в Тильде). */
    phones: {
      nn: '+7 (831) 266-66-45',
      msk: '+7 (495) 492-77-60',
    },
    email: 'avgst@avgst.ru',
    address: 'Деловой центр «Ока», проспект Гагарина 27А к1',
  },
  /* Основная навигация — путь покупателя: выбрать проект, увидеть готовое,
     проверить производство. Контакты остаются кнопкой «Задать вопрос» в
     плашке и блоком в подвале. */
  navigation: [
    { label: copy.projects, href: '/catalog' },
    { label: copy.readyHouses, href: '/catalog?status=ready' },
    { label: copy.mortgage, href: '/family-mortgage' },
    { label: copy.production, href: '/manufacture' },
    { label: copy.exposition, href: '/exposition' },
  ],
  footer: { legal: copy.offerDisclaimer },
  defaultSeo: { title: copy.seoTitle, description: copy.seoDescription },
} as const

/** Соцсети в подвале — между логотипом и коротким описанием.
 *  light — базовое состояние, original — на наведении.
 *  hrefMsk — отдельные аккаунты для региона «Московская область». */
export const FOOTER_SOCIALS = [
  {
    id: "vk",
    label: "ВКонтакте",
    href: "https://vk.com/avg_st",
    hrefMsk: "https://vk.com/avgstroy_msk",
    light: "/social/vk_light.svg",
    original: "/social/vk_original.svg",
  },
  {
    id: "telegram",
    label: "Telegram",
    href: "https://t.me/avgstroy",
    light: "/social/tg_light.svg",
    original: "/social/tg_original.svg",
  },
  {
    id: "max",
    label: "MAX",
    href: "https://max.ru/avg_st",
    light: "/social/max_light.svg",
    original: "/social/max_original.svg",
  },
  {
    id: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/avg_st/",
    hrefMsk: "https://www.instagram.com/avgstroy_msk/",
    light: "/social/instagram_light.svg",
    original: "/social/instagram_original.svg",
  },
  {
    id: "youtube",
    label: "YouTube",
    href: "https://www.youtube.com/@avgstroy",
    light: "/social/youtube_light.svg",
    original: "/social/youtube_original.svg",
  },
] as const

/** Ссылка на соцсеть с учётом региона (МСК — отдельные VK и Instagram). */
export function footerSocialHref(
  item: (typeof FOOTER_SOCIALS)[number],
  region: "nn" | "msk",
): string {
  if (region === "msk" && "hrefMsk" in item && item.hrefMsk) return item.hrefMsk
  return item.href
}

/**
 * Телефон сайта по домену запроса: msk.avgst.ru — московский, любой другой
 * хост (avgst.ru, www, dev01, localhost) — нижегородский. Сборка одна, номер
 * не запекается: тот же принцип, что у счётчика Метрики (activeMetricaCounterId).
 */
export function phoneForHost(host: string | null | undefined): string {
  return regionFromSiteHost(host ?? null) === 'msk' ? SITE.contacts.phones.msk : SITE.contacts.phones.nn
}

/** Год основания компании — нижняя граница копирайта в подвале. */
export const SITE_FOUNDED_YEAR = 2014

/**
 * CMS-часть с готовым диапазоном копирайта «2014 - 2026».
 * Ключ не меняется: часть в CMS остаётся, её текст подменяется в коде
 * текущим годом по Москве (как надзаголовок hero.promo.0 в #114).
 */
export const FOOTER_COPYRIGHT_YEARS_KEY = 'footer.content.0.children.children.0.children.5.children.0.children.3'

// Москва живёт без перехода на летнее время: год один и тот же у сервера
// в любом часовом поясе и у браузера, без опоры на локальные часы машины.
const MOSCOW_YEAR = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Moscow', year: 'numeric' })

/** Текущий календарный год в Europe/Moscow. */
export function copyrightEndYear(now: Date = new Date()): number {
  return Number(MOSCOW_YEAR.format(now))
}

/**
 * Диапазон лет для строки «© … 2014 - 2027».
 * Верхняя граница — текущий год по Москве: в полночь 1 января он меняется
 * без пересборки, потому что страница рендерится на запрос.
 */
export function copyrightYears(now: Date = new Date()): string {
  const end = copyrightEndYear(now)
  if (end <= SITE_FOUNDED_YEAR) return String(SITE_FOUNDED_YEAR)
  return `${SITE_FOUNDED_YEAR} - ${end}`
}
