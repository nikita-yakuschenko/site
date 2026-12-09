export const configurationKeysList = ['kit', 'low', 'middle', 'high'] as const
export type ConfigurationKey = (typeof configurationKeysList)[number]
export const publicConfigurationKeys = ['low', 'middle', 'high'] as const
export type PublicConfigurationKey = (typeof publicConfigurationKeys)[number]

// Fallback labels when technology is unknown. Real UI uses configurationName().
export const configurationNames: Record<ConfigurationKey, string> = {
  kit: 'Старт',
  low: 'Младшая',
  middle: 'Средняя',
  high: 'Старшая',
}

const panelNames: Record<PublicConfigurationKey, string> = { low: 'Стартовая', middle: 'Стандартная', high: 'Проектная' }
const frameNames: Record<PublicConfigurationKey, string> = { low: 'Стартовая', middle: 'Теплый контур', high: 'Жилой дом' }
const modularNames: Record<PublicConfigurationKey, string> = { low: 'Стандартная', middle: 'Проектная', high: 'Под ключ' }

export const isModularTechnology = (badge: unknown) =>
  badge === 'modular' || (typeof badge === 'string' && /модул/i.test(badge))

export const isFrameTechnology = (badge: unknown) =>
  badge === 'frame' || (typeof badge === 'string' && /^каркасн/i.test(badge))

export function configurationName(key: ConfigurationKey, technology: unknown) {
  if (key === 'kit') return configurationNames.kit
  if (isFrameTechnology(technology)) return frameNames[key]
  if (isModularTechnology(technology)) return modularNames[key]
  return panelNames[key]
}

// Public ladder is the same three steps for every technology.
export const configurationKeys = (_modular = false): PublicConfigurationKey[] => [...publicConfigurationKeys]

// kit is priced for dealers and the hidden modular starter.
export const priceConfigurationKeys = (_modular = false): ConfigurationKey[] => [...configurationKeysList]

// «Цена от» и база ипотеки: МД — младшая (Стандартная), КД/ПКД — средняя.
export const catalogFromConfiguration = (modular = false): PublicConfigurationKey => (modular ? 'low' : 'middle')

// Starter kit and the panel/frame low tier stay outside mortgage.
export const mortgageAllowed = (key: ConfigurationKey, modular = false) => key !== 'kit' && !(key === 'low' && !modular)

export function validConfigurationKeys(rows: unknown, modular: boolean): boolean {
  if (!Array.isArray(rows)) return false
  const keys = configurationKeys(modular)
  return rows.length === keys.length && keys.every(key => rows.filter(row => row?.key === key).length === 1)
}
