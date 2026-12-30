'use client'

import { useEffect } from 'react'
import { claimNotFoundGoal } from '../lib/metrica-not-found'

type YandexMetricaFn = ((...args: unknown[]) => void) & { a?: unknown[][] }
type MetricaWindow = Window & { ym?: YandexMetricaFn }

/** Ретраи на случай, если bootstrap Метрики на странице не успел. */
const RETRY_MS = 1000
const MAX_ATTEMPTS = 5

/**
 * Цель 404error на настоящей 404-странице.
 *
 * Счётчик приходит с сервера: он выбран по хосту, поэтому msk и avgst
 * никогда не пишут друг другу. Ограничение — одна отправка на сессию.
 */
export function Metrica404Goal({ counter }: { counter: number }) {
  useEffect(() => {
    if (!counter || typeof window.sessionStorage === 'undefined') return
    if (!claimNotFoundGoal(window.sessionStorage)) return

    let attempt = 0
    let timer = 0
    const fire = () => {
      const ym = (window as MetricaWindow).ym
      if (typeof ym === 'function') {
        ym(counter, 'reachGoal', '404error')
        return
      }
      // Без бесконечного ретрая: счётчик мог быть выключен настройкой CMS.
      if (++attempt >= MAX_ATTEMPTS) return
      timer = window.setTimeout(fire, RETRY_MS)
    }
    fire()
    return () => window.clearTimeout(timer)
  }, [counter])

  return null
}
