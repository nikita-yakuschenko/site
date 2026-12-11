'use client'

import { lazy, Suspense, useEffect } from 'react'
import type { FormSuccessAnimationProps } from './form-success-animation-content'

export type { FormSuccessAnimationProps } from './form-success-animation-content'

function Receipt({
  className,
  greeting,
  title = 'Спасибо! Заявка принята',
  description = 'Мы свяжемся с вами в ближайшее время.',
  actionHref,
  actionLabel,
}: FormSuccessAnimationProps) {
  return <div className={className} role="status" aria-live="polite" aria-atomic="true">
    <div className="lead-submit-feedback__copy">
      {greeting ? <p>{greeting}</p> : null}
      <p className="lead-submit-feedback__title">{title}</p>
      <p>{description}</p>
      {actionHref && actionLabel ? <a className="btn btn-yellow" href={actionHref} target="_blank" rel="noopener noreferrer">{actionLabel}</a> : null}
    </div>
  </div>
}

function StaticSuccess(props: FormSuccessAnimationProps) {
  const { onComplete } = props
  useEffect(() => { onComplete?.() }, [onComplete])
  return <Receipt {...props} />
}

const AnimatedSuccess = lazy(() => import('./form-success-animation-content')
  .then(module => ({ default: module.FormSuccessAnimationContent }))
  .catch(() => ({ default: StaticSuccess })))

export function FormSuccessAnimation(props: FormSuccessAnimationProps) {
  if (!props.active) return null
  return <Suspense fallback={<Receipt {...props} />}>
    <AnimatedSuccess {...props} />
  </Suspense>
}
