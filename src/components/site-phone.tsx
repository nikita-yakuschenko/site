'use client'
import { createContext, useContext, type ReactNode } from 'react'

/**
 * Телефон сайта, посчитанный на сервере по домену запроса.
 *
 * Клиентские компоненты (шапка, подвал, ошибки) не знают хост на первой
 * отрисовке: provider приходит из layout и сразу содержит верный номер,
 * поэтому SSR обоих домёнов совпадает с гидратацией.
 */
const SitePhoneContext = createContext<string>('')

export function SitePhoneProvider({ phone, children }: { phone: string; children: ReactNode }) {
  return <SitePhoneContext.Provider value={phone}>{children}</SitePhoneContext.Provider>
}

export function useSitePhone(): string {
  return useContext(SitePhoneContext)
}
