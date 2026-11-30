'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { useSmartCaptchaLoader } from '@yandex/smart-captcha'

type CaptchaApi = NonNullable<ReturnType<typeof useSmartCaptchaLoader>>

type CaptchaWindow = Window & {
  smartCaptcha?: CaptchaApi
  avgstSmartCaptchaReady?: () => void
}

let sdkLoad: Promise<void> | undefined

function loadCaptchaSdk() {
  const browser = window as CaptchaWindow
  if (browser.smartCaptcha) return Promise.resolve()
  if (sdkLoad) return sdkLoad

  sdkLoad = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://smartcaptcha.cloud.yandex.ru/captcha.js?render=onload&onload=avgstSmartCaptchaReady'
    script.async = true

    function settle(error?: Error) {
      clearTimeout(timeout)
      delete browser.avgstSmartCaptchaReady
      script.onerror = null
      if (error) {
        script.remove()
        reject(error)
      } else resolve()
    }

    const timeout = setTimeout(() => settle(new Error('SmartCaptcha SDK timed out')), 8_000)
    browser.avgstSmartCaptchaReady = () => settle(browser.smartCaptcha ? undefined : new Error('SmartCaptcha SDK unavailable'))
    script.onerror = () => settle(new Error('SmartCaptcha SDK download failed'))
    document.head.append(script)
  }).catch(error => {
    sdkLoad = undefined
    throw error
  })
  return sdkLoad
}

type Verification = {
  controller: AbortController
  resolve: (token: string) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

/** One widget for one validated submission; no idle widgets or background retries. */
export function useLeadCaptcha(active: boolean) {
  const pending = useRef<Verification | null>(null)
  const submission = useRef<AbortController | null>(null)
  const hiddenTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const mounted = useRef(false)
  const enabled = useRef(active)
  const container = useRef<HTMLDivElement>(null)
  const [verificationFailed, setVerificationFailed] = useState(false)
  const [widget, setWidget] = useState<{ siteKey: string; operation: Verification } | null>(null)

  const finish = useCallback((operation: Verification, token?: string, error?: Error) => {
    if (pending.current !== operation) return
    pending.current = null
    clearTimeout(operation.timer)
    clearTimeout(hiddenTimer.current)
    operation.controller.abort()
    if (mounted.current) {
      setWidget(null)
      if (enabled.current) setVerificationFailed(!token)
    }
    if (token?.trim()) operation.resolve(token)
    else operation.reject(error || new Error('Не удалось пройти проверку безопасности'))
  }, [])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      submission.current?.abort()
      if (pending.current) finish(pending.current, undefined, new Error('Форма закрыта'))
    }
  }, [finish])

  useEffect(() => {
    enabled.current = active
    if (!active) submission.current?.abort()
    if (!active && pending.current) finish(pending.current, undefined, new Error('Форма закрыта'))
  }, [active, finish])

  const verify = useCallback(() => new Promise<string>((resolve, reject) => {
    if (pending.current || !mounted.current || !enabled.current) {
      reject(new Error('Проверка уже выполняется или форма закрыта'))
      return
    }
    const operation: Verification = {
      controller: new AbortController(), resolve, reject,
      timer: setTimeout(() => finish(operation, undefined, new Error('SmartCaptcha initialization timed out')), 16_000),
    }
    pending.current = operation
    setVerificationFailed(false)
    fetch('/api/smartcaptcha-config', { cache: 'no-store', signal: operation.controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Недоступна конфигурация проверки безопасности')
        const data = await response.json()
        if (typeof data.siteKey !== 'string' || !data.siteKey.trim()) throw new Error('Не настроена проверка безопасности')
        if (pending.current !== operation) return
        await loadCaptchaSdk()
        if (pending.current === operation && mounted.current) {
          clearTimeout(operation.timer)
          operation.timer = setTimeout(() => finish(operation), 120_000)
          setWidget({ siteKey: data.siteKey, operation })
        }
      })
      .catch(error => finish(operation, undefined, error instanceof Error ? error : new Error(String(error))))
  }), [finish])

  useEffect(() => {
    if (!widget || !container.current || pending.current !== widget.operation) return
    const { operation, siteKey } = widget
    const sdk = (window as CaptchaWindow).smartCaptcha
    if (!sdk) {
      finish(operation)
      return
    }

    let id: number | undefined
    try {
      const options = { sitekey: siteKey, invisible: true, hideShield: true, hl: 'ru' as const }
      id = sdk.render(container.current, options)
      const fail = () => finish(operation)
      sdk.subscribe(id, 'success', token => finish(operation, typeof token === 'string' ? token : undefined))
      sdk.subscribe(id, 'network-error', fail)
      sdk.subscribe(id, 'javascript-error', fail)
      sdk.subscribe(id, 'token-expired', fail)
      sdk.subscribe(id, 'challenge-hidden', () => {
        if (pending.current !== operation) return
        // The provider can emit hidden before success in the same event turn.
        clearTimeout(hiddenTimer.current)
        hiddenTimer.current = setTimeout(fail, 0)
      })
      sdk.execute(id)
    } catch {
      finish(operation)
    }
    return () => {
      if (id !== undefined) sdk.destroy(id)
    }
  }, [finish, widget])

  return {
    verify,
    submissionSignal: () => {
      submission.current?.abort()
      submission.current = new AbortController()
      if (!mounted.current || !enabled.current) submission.current.abort()
      return submission.current.signal
    },
    verificationFailed,
    isMounted: () => mounted.current,
    isActive: () => mounted.current && enabled.current,
    widget: widget ? <div className="smart-captcha" ref={container} /> : null,
  }
}
