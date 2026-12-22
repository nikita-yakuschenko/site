'use client'

import { useState } from 'react'
import Image from 'next/image'
import { IconArrowUpRight, IconBox, IconDimensions, IconLayout2, IconMapPin, IconMountain, IconSun } from '@tabler/icons-react'
import { LeadDialog } from './lead-dialog'
import { architectConsultation, exhibitionVisit, priceLock } from './project-lead-offers'
import priceDropArt from '../../public/generated/imports/img/geist-minus15.png.webp'
import exhibitionArt from '../../public/generated/imports/img/выставочн.png.webp'
import architectArt from '../../public/generated/imports/img/архитектор.png.webp'
import sitePlanningArt from '../../public/generated/imports/img/посадка.png.webp'
import mortgageArt from '../../public/generated/imports/img/онлайн.png.webp'

const offers = [
  {
    kind: 'price-drop',
    background: '#e8edf3',
    art: priceDropArt,
    title: 'Снизили цены до 15%',
    description: 'Выберите дом и успейте зафиксировать выгодные условия',
    label: 'Зафиксировать выгоду на проект',
    cta: 'Зафиксировать цены',
    ctaShort: 'Зафиксировать',
    form: priceLock,
  },
  {
    kind: 'exhibition',
    background: '#e3e8e2',
    art: exhibitionArt,
    title: 'Посетите выставочный дом',
    description: 'Оцените качество, планировку и интерьер',
    label: 'Записаться на просмотр выставочного дома',
    form: exhibitionVisit,
  },
  {
    kind: 'architect',
    background: '#f2e0d3',
    art: architectArt,
    title: 'Консультация с архитектором',
    description: 'Обсудим проект, планировку и пожелания',
    label: 'Записаться на консультацию с архитектором',
    topics: [{ label: 'Планировка', Icon: IconLayout2 }, { label: 'Комплектация', Icon: IconBox }, { label: 'Размеры', Icon: IconDimensions }],
    form: architectConsultation,
  },
  {
    kind: 'site-planning',
    enabled: false,
    background: '#dde5ed',
    art: sitePlanningArt,
    title: 'Посадка дома на участок',
    description: 'Подберём оптимальное размещение дома',
    label: 'Обсудить посадку дома на участок',
    topics: [{ label: 'Рельеф', Icon: IconMountain }, { label: 'Инсоляция', Icon: IconSun }, { label: 'Расположение', Icon: IconMapPin }],
    form: { ...architectConsultation, heading: 'Посадка дома на участок' },
  },
  {
    kind: 'mortgage',
    background: '#f3e8bf',
    art: mortgageArt,
    title: 'Одобрение ипотеки онлайн',
    description: 'Узнайте решение банка, не выходя из дома',
    label: 'Подать заявку на одобрение ипотеки онлайн',
    cta: 'Отправить заявку',
    form: {
      heading: 'Одобрение ипотеки онлайн',
      body: 'Оставьте имя и телефон. Свяжемся с вами, поможем подобрать ипотечную программу и подать заявку.',
      submitLabel: 'Отправить заявку',
      formId: 'mortgage-consultation',
    },
  },
].filter(offer => offer.enabled !== false)

export function CatalogFeedOffer({ index, layout }: { index: number; layout: 'mobile' | 'wide' }) {
  const [open, setOpen] = useState(false)
  const offer = offers[index % offers.length]
  if (!offer) return null

  return (
    <div className="catalog__feed-offer" data-layout={layout} data-offer={offer.kind}>
      <button type="button" className="catalog__feed-offer-trigger" style={{ backgroundColor: offer.background }} aria-label={offer.label} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className="catalog__feed-offer-copy">
          <strong>{offer.title}</strong>
          <span className="catalog__feed-offer-description">{offer.description}</span>
          {offer.topics ? (
            <span className="catalog__feed-offer-topics">
              {offer.topics.map(({ label, Icon }) => <span key={label}><Icon aria-hidden="true" />{label}</span>)}
            </span>
          ) : (
            <span className="catalog__feed-offer-cta">
              <span className="catalog__feed-offer-cta-label">{offer.cta ?? 'Записаться'}</span>
              {offer.ctaShort && <span className="catalog__feed-offer-cta-label-short">{offer.ctaShort}</span>}
              <IconArrowUpRight aria-hidden="true" />
            </span>
          )}
        </span>
        {offer.art && <span className="catalog__feed-offer-art" aria-hidden="true">
          <Image src={offer.art} alt="" unoptimized />
        </span>}
      </button>
      {open && <LeadDialog {...offer.form} cardBackground={offer.background} onClose={() => setOpen(false)} />}
    </div>
  )
}
