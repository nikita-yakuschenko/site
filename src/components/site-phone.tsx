'use client'
import { createContext, useContext, type ReactNode } from 'react'

/**
 * Телефон сайта, посчитанный на сервере по домену запроса.
 *
 * Клиентские компоненты (шапка, подвал, ошибки) не знают хост на первой
 * отрисовке: provider приходит из layout и сразу содержит верный номер,
 * поэтому SSR обоих домёнов совпадает с гидратацией.
 */
const SitePhoneContext = createContext<string | null>(null)

export function SitePhoneProvider({ phone, children }: { phone: string; children: ReactNode }) {
  return <SitePhoneContext.Provider value={phone || null}>{children}</SitePhoneContext.Provider>
}

/**
 * Контракт обязательный: пустой номер — ошибка, а не скрытая шапка без телефона.
 * Новая точка рендера вне провайдера должна падать на сборке или в тесте.
 */
export function useSitePhone(): string {
  const phone = useContext(SitePhoneContext)
  if (!phone) throw new Error('useSitePhone: телефон сайта не задан — рендер вне SitePhoneProvider')
  return phone
}
