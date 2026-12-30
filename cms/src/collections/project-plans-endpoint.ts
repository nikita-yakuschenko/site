import type { Endpoint } from 'payload'
import { authorizeSiteRequest } from './project-hero-endpoint'
import { floorName, variantName } from '../config/project-plans'

// A media relation and its URL come from depth: 1. Without a file the plan keeps its legacy text URL.
const mediaURL = (value: unknown) => typeof value === 'object' && value && typeof (value as { url?: unknown }).url === 'string' ? new URL((value as { url: string }).url, process.env.CMS_PUBLIC_URL).href : null

export const projectPlansEndpoint: Endpoint = {
  path: '/plans', method: 'get', handler: async req => {
    const denied = authorizeSiteRequest(req)
    if (denied) return denied
    const slug = new URL(req.url!).searchParams.get('slug')
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return Response.json({ error: 'Некорректный адрес' }, { status: 400 })
    const result = await req.payload.find({ collection: 'projects', limit: 1, depth: 1, req, overrideAccess: true,
      where: { and: [{ plansContentSource: { equals: 'database' } }, { or: [{ slug: { equals: slug } }, { importKey: { equals: `catalog:${slug}` } }] }] }, select: { plans: true } })
    const record = result.docs[0]
    if (!record) return Response.json({ error: 'Планировки не подключены' }, { status: 404 })
    // The plan stays in `image` for passports and previews; the 3D cut is an addition the site orders.
    const variants = (record.plans || []).map((variant, index) => ({ label: variantName(index),
      floors: (variant.floors || []).map((floor, floorIndex) => {
        const cut3d = mediaURL(floor.cut3d)
        return { label: floorName(floor.label, floorIndex),
          image: mediaURL(floor.photo) ?? floor.image,
          ...(cut3d ? { cut3d } : {}),
          ...(floor.primaryImage === 'plan' || (floor.primaryImage === 'cut3d' && cut3d) ? { primary: floor.primaryImage } : {}),
          rooms: (floor.rooms || []).map(room => ({ name: room.name, area: room.area })),
        }
      }),
    }))
    return Response.json({ variants }, { headers: { 'Cache-Control': 'no-store' } })
  },
}
