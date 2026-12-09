import type { Project } from '../payload-types'
import { catalogFromConfiguration, isModularTechnology } from '../../../src/lib/catalog/configuration-rules'

// Безнал выбранной «цены от»-комплектации (МД — low, остальное — middle).
export function catalogPrice(project: Project, importedPrice?: number | null) {
  const key = catalogFromConfiguration(isModularTechnology(project.technologyBadge))
  return project.recordType === 'ready-home'
    ? project.readyHome?.salePrice
    : importedPrice ?? project.configurations?.find(row => row.key === key)?.price ?? project.priceAmount
}
