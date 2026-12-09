// Ключ прайса = способ оплаты + география. На сайт уходят только безнал НН/МСК.
// Порядок значений совпадает с enum в базе. Экран проекта показывает другой порядок.
export const priceKinds = [
  { value: 'cashless-msk', label: 'Безнал МСК', public: true },
  { value: 'cashless-nn', label: 'Безнал НН', public: true },
  { value: 'cash-nn', label: 'Нал НН', public: false },
  { value: 'cash-msk', label: 'Нал МСК', public: false },
  { value: 'cashless-dealer', label: 'Безнал дилер', public: false },
  { value: 'cash-dealer', label: 'Нал дилер', public: false },
] as const

export type PriceKind = (typeof priceKinds)[number]['value']
export type SitePriceRegion = 'nn' | 'msk'

const priceKindFormOrder = ['cashless-nn', 'cash-nn', 'cashless-msk', 'cash-msk', 'cashless-dealer', 'cash-dealer'] as const satisfies readonly PriceKind[]
export const priceKindsInForm = priceKindFormOrder.map(value => priceKinds.find(kind => kind.value === value)!)

export const isPriceKind = (value: unknown): value is PriceKind => priceKinds.some(kind => kind.value === value)
export const isPublicPriceKind = (value: unknown) => priceKinds.some(kind => kind.value === value && kind.public)

export const cashlessKind = (region: SitePriceRegion): PriceKind => region === 'msk' ? 'cashless-msk' : 'cashless-nn'
export const cashKind = (region: SitePriceRegion): PriceKind => region === 'msk' ? 'cash-msk' : 'cash-nn'

export function siteRegionOf(kind: PriceKind): SitePriceRegion | 'dealer' {
  if (kind.endsWith('-msk')) return 'msk'
  if (kind.endsWith('-dealer')) return 'dealer'
  return 'nn'
}

export const isCashlessKind = (kind: PriceKind) => kind.startsWith('cashless-')
export const isCashKind = (kind: PriceKind) => kind.startsWith('cash-')
export const isDealerKind = (kind: PriceKind) => kind.endsWith('-dealer')

// Сводка/фид: дилер — kit; МД — low; КД/ПКД — middle. Совпадает с catalogFromConfiguration.
export const summaryConfiguration = (kind: PriceKind, modular = false) =>
  isDealerKind(kind) ? 'kit' : modular ? 'low' : 'middle'
