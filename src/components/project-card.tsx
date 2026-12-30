'use client'
import { useRegionCode } from './region-bootstrap'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { IconBath, IconBed, IconHeart, IconRulerMeasure, IconShare3, IconStairs } from '@tabler/icons-react'
import { copy } from '../lib/copy'
import {
  readFavorites,
  readServerFavorites,
  subscribeFavorites,
  toggleFavorite,
} from '../lib/favorites'
import { shareProject } from '../lib/share'
import { trackMetricaAction } from '../lib/metrica-form-goals'
import { recordCardShare, recordSessionView } from '../lib/project-view'
import { optimizedSrc, optimizedSrcSet } from '../lib/media'
import type { CatalogProject } from '../lib/catalog/types'
import { catalogDisplayPrice } from '../lib/catalog/display-price'

export function ProjectCard({ project, showPrice = true, locationLabel, priority = false, darkAccent = false, onOpen }: { project: CatalogProject; showPrice?: boolean; locationLabel?: string; priority?: boolean; darkAccent?: boolean; onOpen?: () => void }) {
  const region = useRegionCode()
  const price = catalogDisplayPrice(project, region)
  const priceLabel = price ? `от ${price.toLocaleString('ru-RU')} руб.` : 'Цена уточняется'
  // Подписка на внешнее хранилище вместо синхронизации через эффект.
  const favorites = useSyncExternalStore(subscribeFavorites, readFavorites, readServerFavorites)
  const favorite = favorites.includes(project.id)

  // Состояние загрузки привязано к конкретному адресу картинки, поэтому при
  // смене проекта сбрасывается само, без эффекта.
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const imageLoaded = loadedUrl !== null && loadedUrl === project.imageUrl
  const imageMissing = !project.imageUrl || failedUrl === project.imageUrl

  const specs = [
    { icon: IconRulerMeasure, label: `${project.area} ${copy.specArea}` },
    { icon: IconStairs, label: `${project.floors} ${copy.specFloors}` },
    { icon: IconBed, label: `${project.bedrooms} ${copy.specBed}` },
    { icon: IconBath, label: `${project.bathrooms} ${copy.specBath}` },
  ]

  const badge = project.readyHome ? copy.readyOnly : project.technologyBadge
  /* Переход в карточку проекта с миниатюры, заголовка или кнопки. */
  const trackCardCta = () => trackMetricaAction('card_cta')
  return (
    <article className="card" data-card-accent={darkAccent || undefined}>
      <div className="card__top">
        {(() => {
          const media = <>
            {imageMissing ? (
              <span className="card__empty">{copy.noPhoto}</span>
            ) : (
              <img
                src={optimizedSrc(project.imageUrl, 828)}
                srcSet={optimizedSrcSet(project.imageUrl, [384, 828])}
                sizes="(max-width: 699px) calc(100vw - 32px), (max-width: 1099px) 50vw, 360px"
                alt=""
                loading={priority ? 'eager' : 'lazy'}
                fetchPriority={priority ? 'high' : 'low'}
                decoding="async"
                className={imageLoaded ? 'is-loaded' : ''}
                onLoad={() => setLoadedUrl(project.imageUrl)}
                onError={() => setFailedUrl(project.imageUrl)}
                ref={(el) => {
                  if (!el) return
                  if (el.complete && el.naturalWidth > 0) setLoadedUrl(project.imageUrl)
                  // Chrome не начинает lazy-картинку, если она уже в кадре после
                  // клиентского перехода, пока страницу не прокрутят.
                  if (el.loading !== 'lazy') return
                  const observer = new IntersectionObserver((entries) => {
                    if (!entries.some((entry) => entry.isIntersecting)) return
                    el.loading = 'eager'
                    observer.disconnect()
                  })
                  observer.observe(el)
                  return () => observer.disconnect()
                }}
              />
            )}
            <span className="badge">
              {badge}
            </span>
          </>
          // В подборке карточка целиком — триггер формы: ссылок с href нет,
          // чтобы Ctrl/средний клик и Enter не открывали страницу проекта.
          return onOpen
            ? <div className="card__media">{media}</div>
            : <Link href={project.href} prefetch={false} className="card__media" onClick={trackCardCta} aria-label={badge ? `${project.name}. ${badge}` : project.name}>{media}</Link>
        })()}
        <div className="card__actions">
          <button type="button" className="icon-btn" aria-label={copy.share} onClick={() => void shareProject(project).then(shared => { if (!shared) return; trackMetricaAction('project_share'); return recordCardShare(project.slug) })}>
            <IconShare3 size={16} stroke={1.75} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={favorite ? copy.favoriteRemove : copy.favoriteAdd}
            aria-pressed={favorite}
            onClick={() => { const next = toggleFavorite(project.id); if (!favorite && next.includes(project.id)) { trackMetricaAction('project_like'); void recordSessionView(project.slug) } }}
          >
            <IconHeart size={16} fill={favorite ? 'currentColor' : 'none'} className={favorite ? 'is-fav' : undefined} />
          </button>
        </div>
      </div>
      <div className="card__body">
        <div className="card__line">
          {locationLabel ? <div className="card__heading">
            {onOpen ? <h3>{project.name}</h3> : <Link className="card__title-link" href={project.href} prefetch={false} onClick={trackCardCta}><h3>{project.name}</h3></Link>}
            <span className="card__location-badge" aria-label={`Выставочная площадка: ${locationLabel}`}>{locationLabel}</span>
          </div> : onOpen ? <h3>{project.name}</h3> : <Link className="card__title-link" href={project.href} prefetch={false} onClick={trackCardCta}>
            <h3>{project.name}</h3>
          </Link>}
          <ul className="specs">
            {specs.map((spec) => {
              const Icon = spec.icon
              return (
                <li key={spec.label}>
                  <Icon size={16} stroke={1.75} />
                  <span>{spec.label}</span>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="card__line">
          {showPrice && <p className="price">{priceLabel}</p>}
          {onOpen ? (
            <span className="btn btn-yellow card__cta" aria-hidden="true">
              {project.readyHome ? copy.viewReadyHome : copy.viewProject}
            </span>
          ) : (
            <Link className="btn btn-yellow card__cta" href={project.href} prefetch={false} onClick={trackCardCta}>
              {project.readyHome ? copy.viewReadyHome : copy.viewProject}
            </Link>
          )}
        </div>
      </div>
      {/* Прозрачная кнопка на всю карточку: клик, Ctrl/средний клик, Enter и
          Space открывают форму. Кнопки «поделиться» и «избранное» лежат выше
          по z-index и работают как раньше. */}
      {onOpen ? (
        <button type="button" className="card__overlay" aria-label="Рассчитать стоимость проекта" onClick={() => { trackMetricaAction('price_calculation_click'); onOpen() }} />
      ) : null}
    </article>
  )
}
