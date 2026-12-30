import type { PlanFloor, PlanVariant } from './types'
import { isHeroImage } from './project-hero-data'
export function isPlanVariants(value: unknown): value is PlanVariant[] {
  return Array.isArray(value) && value.every(variant => variant && typeof variant.label === 'string' && Array.isArray(variant.floors) && variant.floors.length > 0 && variant.floors.every((floor: { label?: unknown; image?: unknown; cut3d?: unknown; primary?: unknown; rooms?: unknown }) => typeof floor.label === 'string' && isHeroImage(floor.image) && (floor.cut3d == null || isHeroImage(floor.cut3d)) && (floor.primary == null || floor.primary === 'plan' || floor.primary === 'cut3d') && Array.isArray(floor.rooms) && floor.rooms.length > 0 && floor.rooms.every(room => room && typeof room.name === 'string' && Boolean(room.name.trim()) && typeof room.area === 'string' && /^\d+(?:[.,]\d+)?(?:\s*м[²2])?$/.test(room.area.trim()) && Number.parseFloat(room.area.replace(',', '.')) > 0)))
}
/** Изображения этажа в порядке показа: заполненный 3D-разрез идёт первым, пока главным явно не выбран план. */
export function planFloorImages(floor: PlanFloor) {
  const plan = { kind: 'plan' as const, image: floor.image }
  if (!floor.cut3d) return [plan]
  const cut3d = { kind: 'cut3d' as const, image: floor.cut3d }
  return floor.primary === 'plan' ? [plan, cut3d] : [cut3d, plan]
}
