'use client'
import Link from 'next/link'
import type { ComponentProps } from 'react'
import { trackMetricaAction } from '../lib/metrica-form-goals'

/** Ссылка внутри серверного блока, которая заодно отправляет цель Метрики. */
export function MetricaLink({ event, onClick, ...props }: ComponentProps<typeof Link> & { event: string }) {
  return <Link {...props} onClick={e => { trackMetricaAction(event); onClick?.(e) }} />
}
