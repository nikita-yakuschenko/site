'use client'
import { useFormFields } from '@payloadcms/ui'
import { useEffect, useRef, type RefObject } from 'react'
import { floorName, variantName } from '../../config/project-plans'
type FloorDraft = { label: string; image: string; cut3d?: string; primary?: 'plan' | 'cut3d'; rooms: { name: string; area: string }[] }
type Draft = { label: string; floors: FloorDraft[] }
export function usePlansPreview(project: boolean, frame: RefObject<HTMLIFrameElement | null>, origin: string) {
  const rows = useFormFields(([fields]) => project && (fields.plansContentSource?.value === 'database' || (fields.plans?.rows?.length ?? 0) > 0) ? (fields.plans?.rows || []).map((_, index) => ({
    label: variantName(index),
    floors: (fields[`plans.${index}.floors`]?.rows || []).map((_, floorIndex) => {
      const path = `plans.${index}.floors.${floorIndex}`
      return { label: floorName(fields[`${path}.label`]?.value as string, floorIndex), photo: fields[`${path}.photo`]?.value, cut3d: fields[`${path}.cut3d`]?.value,
        image: fields[`${path}.image`]?.value, primary: fields[`${path}.primaryImage`]?.value,
        rooms: (fields[`${path}.rooms`]?.rows || []).map((_, roomIndex) => ({ name: String(fields[`${path}.rooms.${roomIndex}.name`]?.value || ''), area: String(fields[`${path}.rooms.${roomIndex}.area`]?.value || '') })) }
    }),
  })) : null)
  const latest = useRef<Draft[] | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    async function update() {
      if (!rows) { latest.current = null; return }
      try {
        // A media relation is an id in the form until it is uploaded; both floor images resolve the same way.
        const url = async (value: unknown) => value ? typeof value === 'object' ? (value as { url?: string }).url : await fetch(`/api/media/${value}?depth=0`, { signal: controller.signal }).then(response => response.ok ? response.json() : null).then((media: { url?: string } | null) => media?.url) : null
        const variants = await Promise.all(rows.map(async variant => ({ label: variant.label, floors: await Promise.all(variant.floors.map(async floor => {
          const [plan, cut3d] = await Promise.all([url(floor.photo), url(floor.cut3d)])
          const primary = floor.primary === 'plan' ? 'plan' as const : floor.primary === 'cut3d' && cut3d ? 'cut3d' as const : undefined
          return { label: floor.label, image: plan ? new URL(plan, window.location.origin).href : String(floor.image || ''),
            ...(cut3d ? { cut3d: new URL(cut3d, window.location.origin).href } : {}), ...(primary ? { primary } : {}), rooms: floor.rooms }
        })) })))
        if (controller.signal.aborted) return
        latest.current = variants
        frame.current?.contentWindow?.postMessage({ type: 'avgst:preview-plans', variants }, origin)
      } catch { /* Keep the previous valid preview while the file is loading. */ }
    }
    void update()
    return () => controller.abort()
  }, [rows, frame, origin])
  return latest
}
