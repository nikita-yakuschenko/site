"use client";
import { useRegionCode } from "./region-bootstrap";
import { CMSContentBlock } from './cms-content'
import { useCatalogCollections, useReadyHouses } from './catalog-availability'
import { collectionHref } from '../lib/catalog/collection'
import { TrackedPhone } from './tracked-phone'

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from "react";
import {
  IconBuilding,
  IconBuildingFactory2,
  IconFileText,
  IconMail,
  IconMenu2,
  IconMoon,
  IconPhone,
  IconSun,
  IconX,
} from "@tabler/icons-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LeadDialog } from "./lead-dialog";
import { copy } from "../lib/copy";
import { copyrightYears, FOOTER_COPYRIGHT_YEARS_KEY, FOOTER_SOCIALS, footerSocialHref } from "../lib/site";
import { mediaUrl } from "../lib/media-url";
import { telHref } from "../lib/phone";
import { OfficeStatusIndicator } from "./office-status";
import { RegionSwitch } from "./region-switch";
import { useSitePhone } from "./site-phone";
import { useTechBarTheme } from "./use-tech-bar-theme";

type NavItem = { label?: string | null; href?: string | null };
function HeaderNavLink({ available, ...props }: ComponentProps<typeof Link> & { available: boolean }) {
  return available ? <Link {...props} /> : null
}
function CatalogCollectionLink({ collection, ...props }: ComponentProps<typeof Link> & { collection: string }) {
  const collections = useCatalogCollections()
  return collections.includes(collection) ? <Link {...props} href={collectionHref(collection)} /> : null
}

type MediaLike = { url?: string | null } | number | string | null | undefined;

/**
 * Служебная навигация шапки на остальных страницах. На странице квиза её нет:
 * там техническая полоса показывает только регион, статус офиса и тему.
 */
type MetaGroup = {
  readonly secondary?: boolean;
  readonly links: readonly { label: string; href: string }[];
};

const META_LINK_GROUPS: readonly MetaGroup[] = [
  {
    links: [
      { label: copy.about, href: "/about" },
      { label: copy.business, href: "/business" },
    ],
  },
];

export function SiteChrome({
  name,
  logo,
  email,
  navigation,
  overlay,
  children,
  footer,
  about,
  subrow,
}: {
  name: string;
  logo?: MediaLike;
  email?: string | null;
  /** Раньше одной строкой в футере; адрес теперь из copy (улица + ДЦ). */
  address?: string | null;
  /** Оставлен ради вызовов SiteChrome: меню шапки его больше не рендерит. */
  navigation?: NavItem[] | null;
  overlay?: boolean;
  children: ReactNode;
  footer?: string | null;
  about?: string | null;
  /** Ряд под плашкой: крошки и действия со страницей, лежат на кадре. */
  subrow?: ReactNode;
}) {
  const pathname = usePathname();
  const catalogPage = pathname === "/catalog";
  // Страница квиза — единственная, где шапка без меню и служебных ссылок.
  const quizPage = pathname === "/quiz/modular";
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!catalogPage) return;
    const header = headerRef.current;
    const inner = header?.querySelector<HTMLElement>('.site-header__inner');
    const plaque = header?.querySelector<HTMLElement>('.site-header__plaque');
    if (!header || !inner || !plaque) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const root = document.documentElement;
    const update = () => {
      const height = plaque.getBoundingClientRect().height;
      header.style.setProperty('--header-plaque-height', `${height}px`);
      root.style.setProperty('--site-header-offset', desktop.matches ? `${height + 32}px` : '0px');
      // The inner stays in the document flow when the plaque becomes fixed.
      header.classList.toggle('is-stuck', desktop.matches && inner.getBoundingClientRect().top < 0);
    };
    const observer = new ResizeObserver(update);
    observer.observe(plaque);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      root.style.removeProperty('--site-header-offset');
      header.classList.remove('is-stuck');
    };
  }, [catalogPage]);

  const hasReadyHouses = useReadyHouses();
  /* Форма из шапки: открывается поверх страницы, а не уводит якорем. */
  const [askOpen, setAskOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const { theme: techBarTheme, toggle: toggleTechBarTheme } = useTechBarTheme();
  const regionCode = useRegionCode();
  // Номер один на домен: тот же для шапки, меню и подвала, независимо от
  // выбранного региона и подмены Roistat (она ищет базовый номер по tel:).
  const displayPhone = useSitePhone();

  const src = mediaUrl(logo) || "/logo_lg.svg";
  // Пункты меню для остальных страниц; на странице квиза меню не рендерится.
  const items = (navigation?.filter(
    (item) => item.label && item.href && item.href !== "/",
  ) || [
    { label: copy.catalogProjects, href: "/catalog" },
    { label: copy.contacts, href: "/contacts" },
  ]) as Array<{ label: string; href: string }>;
  const years = copyrightYears();

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  return (
    <div className={catalogPage ? "site-shell site-shell--catalog" : "site-shell"}>
      <header
        ref={headerRef}
        className={
          overlay
            ? "site-header site-header--overlay"
            : "site-header site-header--solid"
        }
      >
        {/* Технический ряд — сплошная полоса во всю ширину вьюпорта, поэтому
            он лежит вне контейнера с ограниченной шириной: полоса тянется от
            края до края, а содержимое внутри держит ширину страницы. */}
        <CMSContentBlock cmsBlockKey="technicalHeader"><div className="site-header__bar" data-tech-theme={techBarTheme} data-cms-block="technicalHeader">
          <div className="site-header__meta">
            <span data-cms-block="technicalHeader.region" style={{ display: 'contents' }}><RegionSwitch /></span>
            {/* На странице квиза служебных ссылок в полосе нет: только регион,
                статус офиса и тема. На остальных страницах — как в main. */}
            {quizPage ? null : (
              <nav className="site-meta-nav" aria-label={copy.metaNavAria} data-cms-block="technicalHeader.navigation">
                {META_LINK_GROUPS.map((group) => (
                  <span
                    key={group.links[0]?.href}
                    className={group.secondary ? "site-meta-nav__group site-meta-nav__group--secondary" : "site-meta-nav__group"}
                  >
                    {group.links.map((item, index) => (
                      <Fragment key={item.href}>
                        <Link className="site-meta-link" href={item.href} key={item.href}>
                          {item.label}
                        </Link>
                        {index === 0 && <Link className="site-meta-link" href="/journal" data-cms-content-connected="true">Журнал</Link>}
                      </Fragment>
                    ))}
                  </span>
                ))}
              </nav>
            )}
            <span data-cms-block="technicalHeader.status" style={{ display: 'contents' }}><OfficeStatusIndicator /></span>
            {/* Переключатель темы полосы: виден на всех ширинах. */}
            <button
              type="button"
              className="site-tech-theme"
              data-cms-block="technicalHeader.theme"
              aria-label={copy.techBarThemeAria}
              aria-pressed={techBarTheme === "light"}
              onClick={toggleTechBarTheme}
            >
              {techBarTheme === "light" ? (
                <IconMoon size={18} stroke={1.75} aria-hidden="true" />
              ) : (
                <IconSun size={18} stroke={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div></CMSContentBlock>

        <CMSContentBlock cmsBlockKey="mainHeader"><div className="site-header__inner" data-cms-block="mainHeader">
          <div className="site-header__plaque">
            <Link href="/" className="site-header__brand" aria-label={name} data-cms-block="mainHeader.logo">
              <img
                className="site-header__logo site-header__logo--lg"
                src={src}
                alt=""
                width={143}
                height={40}
                fetchPriority="low"
              />
              <img
                className="site-header__logo site-header__logo--sm"
                src="/logo.svg"
                alt=""
                width={42}
                height={40}
                fetchPriority="low"
              />
            </Link>

            {quizPage ? null : (
              <nav className="site-header__nav" aria-label={copy.navAria} data-cms-block="mainHeader.navigation">
                {items.map((item) => (
                  <HeaderNavLink
                    key={`${item.href}-${item.label}`}
                    href={item.href}
                    available={item.href !== '/catalog?status=ready' || hasReadyHouses}
                  >
                    {item.label}
                  </HeaderNavLink>
                ))}
              </nav>
            )}

            <div className="site-header__aside" data-cms-block="mainHeader.contacts">
              <TrackedPhone key={displayPhone} className="site-header__phone" href={telHref(displayPhone)}>
                {displayPhone}
              </TrackedPhone>
              <button
                type="button"
                className="btn btn-yellow site-header__cta"
                onClick={() => setAskOpen(true)}
              >
                {copy.askQuestion}
              </button>
              {quizPage ? null : (
                <button
                  type="button"
                  className="site-header__burger"
                  aria-label={copy.menu}
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  {menuOpen ? <IconX size={22} /> : <IconMenu2 size={22} />}
                </button>
              )}
            </div>
          </div>

          {/* Крошки и действия лежат прямо на кадре, отдельно от плашки:
              это служебный слой страницы, а не часть шапки сайта. Контраст
              им даёт собственная растушёванная подложка, не общая плашка. */}
          {subrow ? <div className="site-header__subrow">{subrow}</div> : null}
        </div></CMSContentBlock>
      </header>

      {/* Меню шапки — только на остальных страницах; на странице квиза его нет. */}
      {!quizPage && menuOpen ? (
        <div className="site-menu">
          <button
            type="button"
            className="site-menu__backdrop"
            aria-label={copy.close}
            onClick={() => setMenuOpen(false)}
          />
          <div className="site-menu__panel" data-tech-theme={techBarTheme}>
            <div className="site-menu__top">
              <Link href="/" className="site-menu__brand" aria-label={name} onClick={() => setMenuOpen(false)}>
                <img className="site-menu__logo" src={techBarTheme === "light" ? "/logo_lg_black.svg" : src} alt="" width={143} height={40} />
              </Link>
              <button
                type="button"
                className="site-menu__theme"
                aria-label={copy.techBarThemeAria}
                aria-pressed={techBarTheme === "light"}
                onClick={toggleTechBarTheme}
              >
                {techBarTheme === "light" ? (
                  <IconMoon size={18} stroke={1.75} aria-hidden="true" />
                ) : (
                  <IconSun size={18} stroke={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
            <nav>
              <Link href="/" onClick={() => setMenuOpen(false)}>
                {copy.breadcrumbsHome}
              </Link>
              {items.map((item) => (
                <HeaderNavLink
                  key={`m-${item.href}`}
                  href={item.href}
                  available={item.href !== '/catalog?status=ready' || hasReadyHouses}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </HeaderNavLink>
              ))}
              {/* Служебные разделы: в узкой шапке ряд со ссылками скрыт,
                  и без этого списка они были бы недостижимы. Группы
                  сохраняют порядок, разделяются чертой. */}
              {META_LINK_GROUPS.map((group, groupIndex) => (
                <Fragment key={`menu-${group.links[0]?.href}`}>
                  {groupIndex === 0 ? (
                    <span className="site-menu__rule" aria-hidden="true" />
                  ) : null}
                  {group.links.map((item, index) => (
                    <Fragment key={item.href}>
                      <Link
                        key={`menu-${item.href}`}
                        href={item.href}
                        onClick={() => setMenuOpen(false)}
                      >
                        {item.label}
                      </Link>
                      {index === 0 && <Link href="/journal" onClick={() => setMenuOpen(false)}>Журнал</Link>}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
            </nav>
            <TrackedPhone
              key={`menu-${displayPhone}`}
              className="site-menu__phone"
              href={telHref(displayPhone)} suppressHydrationWarning
              onClick={() => setMenuOpen(false)}
            >
              {displayPhone}
            </TrackedPhone>
            <button
              type="button"
              className="btn btn-yellow site-menu__ask"
              onClick={() => setAskOpen(true)}
            >
              {copy.askQuestion}
            </button>
          </div>
        </div>
      ) : null}

      {children}

      {/* В CMS лежит «2014 - 2026» целиком. Правый год считаем в коде по Москве:
          сама часть в CMS остаётся, позиционный ключ не сдвигается (#114). */}
      <CMSContentBlock cmsBlockKey="footer" textOverrides={{ [FOOTER_COPYRIGHT_YEARS_KEY]: years }}><footer className="site-footer" id="footer" data-cms-block="footer">
        <div className="footer-grid">
          <div className="footer-brand-col">
            <Link href="/" className="site-footer__brand">
              <img src={src} alt={name} width={143} height={40} loading="lazy" />
            </Link>
            <nav className="footer-socials" aria-label={copy.socialsAria}>
              {FOOTER_SOCIALS.map((item) => (
                <a
                  key={item.id}
                  className={`footer-social footer-social--${item.id}`}
                  href={footerSocialHref(item, regionCode)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.label}
                >
                  <img
                    className="footer-social__icon footer-social__icon--light"
                    src={item.light}
                    alt=""
                    width={22}
                    height={22}
                    decoding="async"
                    loading="lazy"
                  />
                  <img
                    className="footer-social__icon footer-social__icon--original"
                    src={item.original}
                    alt=""
                    width={22}
                    height={22}
                    decoding="async"
                    loading="lazy"
                  />
                </a>
              ))}
            </nav>
            <p className="footer-about">{about || copy.footerAbout}</p>
            <div className="footer-policies">
              <Link className="footer-policy" href={copy.personalDataHref}>
                <IconFileText size={16} stroke={1.75} aria-hidden="true" />
                {copy.personalData}
              </Link>
              <Link className="footer-policy" href={copy.cookiePolicyHref}>
                <IconFileText size={16} stroke={1.75} aria-hidden="true" />
                {copy.cookiePolicy}
              </Link>
            </div>
            <p className="footer-muted footer-offer">
              {footer || copy.offerDisclaimer}
            </p>
            <div className="footer-legal" data-cms-block="footer.legal">
              <p className="footer-muted">
                © {copy.footerCopyrightName} {years}
              </p>
              <p className="footer-muted footer-inn">ИНН&nbsp;5261106177</p>
            </div>
          </div>
          <div className="footer-mid" data-cms-block="footer.navigation">
            <div className="footer-section">
              <h3>{copy.footerClients}</h3>
              <nav className="footer-nav" aria-label={copy.footerClients}>
                <Link href="/exposition">{copy.exposition}</Link>
                <HeaderNavLink href="/catalog?status=ready" available={hasReadyHouses}>{copy.readyHouses}</HeaderNavLink>
                <Link href="/family-mortgage">{copy.mortgage}</Link>
              </nav>
            </div>
            <div className="footer-section">
              <h3>{copy.footerBusiness}</h3>
              <nav className="footer-nav" aria-label={copy.footerBusiness}>
                <Link href="/business">{copy.business}</Link>
                <Link href="/dealers">{copy.dealers}</Link>
              </nav>
            </div>
            <div className="footer-section">
              <h3>{copy.catalogFooter}</h3>
              <nav className="footer-nav" aria-label={copy.catalogFooter}>
                <Link href="/catalog">{copy.catalog}</Link>
                <CatalogCollectionLink collection="modular" href="/catalog?tech=modular">{copy.seriesModular}</CatalogCollectionLink>
                <CatalogCollectionLink collection="panel" href="/catalog?tech=panel">{copy.seriesPanel}</CatalogCollectionLink>
                <CatalogCollectionLink collection="barn" href="/catalog?series=barn">{copy.seriesBarn}</CatalogCollectionLink>
                <CatalogCollectionLink collection="aframe" href="/catalog?series=aframe">{copy.seriesAframe}</CatalogCollectionLink>
              </nav>
            </div>
            <div className="footer-section">
              <h3>{copy.footerGroupAbout}</h3>
              <nav className="footer-nav" aria-label={copy.footerGroupAbout}>
                <Link href="/about">{copy.about}</Link>
                <Link href="/manufacture">{copy.production}</Link>
              </nav>
            </div>
          </div>
          <div className="footer-contacts-col" data-cms-block="footer.contacts">
            <h3>{copy.contacts}</h3>
            <div className="footer-contacts">
              <div className="footer-contacts__place">
                <span className="footer-contacts__eyebrow" data-cms-content-connected={regionCode === 'msk' || undefined}>
                  {regionCode === 'msk' ? copy.headOfficeLabel : copy.contactsPlaceOffice}
                </span>
                <p className="footer-contacts__row">
                  <IconBuilding size={18} stroke={1.75} aria-hidden="true" />
                  <span>
                    <span className="footer-contacts__primary">
                      {copy.officeAddressLine}
                    </span>
                    <span className="footer-contacts__hint">
                      {copy.officeAddressTitle}
                    </span>
                    {regionCode === 'msk' ? <span className="footer-contacts__hint" data-cms-content-connected style={{ order: -1 }}>{copy.headOfficeCity}</span> : null}
                  </span>
                </p>
              </div>
              <div className="footer-contacts__place">
                <span className="footer-contacts__eyebrow">
                  {copy.contactsPlaceFactory}
                </span>
                <p className="footer-contacts__row">
                  <IconBuildingFactory2
                    size={18}
                    stroke={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    <span className="footer-contacts__primary">
                      {copy.factoryAddressTitle}
                    </span>
                    <span className="footer-contacts__hint">
                      {copy.factoryAddressLine}
                    </span>
                    {regionCode === 'msk' ? <span className="footer-contacts__hint" data-cms-content-connected style={{ order: -1 }}>{copy.headOfficeCity}</span> : null}
                  </span>
                </p>
              </div>
              <TrackedPhone
                key={`footer-${displayPhone}`}
                className="footer-contacts__row footer-contacts__row--link"
                href={telHref(displayPhone)} suppressHydrationWarning
              >
                <IconPhone size={18} stroke={1.75} aria-hidden="true" />
                <span suppressHydrationWarning>{displayPhone}</span>
              </TrackedPhone>
              {email ? (
                <a
                  className="footer-contacts__row footer-contacts__row--link"
                  href={`mailto:${email}`}
                >
                  <IconMail size={18} stroke={1.75} aria-hidden="true" />
                  <span>{email}</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </footer></CMSContentBlock>

      {askOpen ? <LeadDialog withMessage formId="header-question" meta={{ pageTitle: typeof document === "undefined" ? "" : document.title }} onClose={() => setAskOpen(false)} /> : null}
    </div>
  );
}
