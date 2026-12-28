'use client'
import { useRegionCode } from './region-bootstrap'
import { usePathname, useRouter } from 'next/navigation'

import { useEffect, useRef, useState } from 'react'
import { copy } from '../lib/copy'
import { trackMetricaAction } from '../lib/metrica-form-goals'
import {
  REGIONS,
  selectRegionCode,
  type RegionCode,
} from '../lib/regions'
import { applyRegionCalltracking } from '../lib/roistat-region'
import { regionSwitchUrl } from '../lib/region-traffic'

export function RegionSwitch() {
  const router = useRouter()
  // Короткое название — только на странице квиза: там полоса без герба и
  // без меню, и «Н. Новгород» освобождает место словам статуса. На остальных
  // страницах разметка полосы остаётся прежней, как в main.
  const quizPage = usePathname() === '/quiz/modular'
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const code = useRegionCode()
  const current = REGIONS.find((region) => region.code === code) || REGIONS[0]

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function select(next: RegionCode): void {
    const destination = regionSwitchUrl(new URL(window.location.href), next)
    if (next !== code || destination) trackMetricaAction('region_switch')
    if (destination) {
      window.location.assign(destination.href)
      return
    }
    selectRegionCode(next)
    applyRegionCalltracking(next)
    setOpen(false)
    router.refresh()
  }

  return (
    <div className="site-region" ref={root}>
      <button
        type="button"
        className="site-region__trigger"
        aria-label={`${copy.regionChoose}: ${current.name}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <img className={`site-region__mark site-region__mark--${current.tone}`} src={current.mark} alt="" width={18} height={24} fetchPriority="low" />
        <span className="site-region__name">
          <span className="site-region__sizer" aria-hidden="true">
            {REGIONS.map((region) => (
              <span key={region.code}>{region.name}</span>
            ))}
          </span>
          <span className="site-region__label site-region__label--full">{current.name}</span>
          {quizPage ? (
            <span className="site-region__label site-region__label--short">{current.short}</span>
          ) : null}
        </span>
        {/* Шеврона нет: подчёркивание названия города уже говорит, что сюда
            можно нажать, а стрелка повторяла то же самое второй раз. */}
      </button>

      {open ? (
        <ul className="site-region__menu" role="listbox" aria-label={copy.regionChoose}>
          {REGIONS.map((region) => (
            <li key={region.code} role="none">
              <button
                type="button"
                role="option"
                className="site-region__option"
                aria-selected={region.code === current.code}
                onClick={() => select(region.code)}
              >
                <img className={`site-region__mark site-region__mark--${region.tone}`} src={region.mark} alt="" width={22} height={30} loading="lazy" />
                <span className="site-region__option-name">{region.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
