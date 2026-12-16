import type { Payload } from 'payload'
import { independentReviewPosterFields, isStockReviewPoster, legacyReviewPosterKey } from '../../../src/lib/independent-review-posters'

export async function ensureIndependentReviewCovers(payload: Payload) {
  const { docs } = await payload.find({
    collection: 'blocks',
    where: { key: { like: 'independentReview' } },
    pagination: false, depth: 0, overrideAccess: true,
  })

  for (const block of docs) {
    const key = block.key
    if (!key || (key !== 'independentReview' && !key.startsWith('independentReview-page-'))) continue
    const current = block.parts || []
    const legacyKey = legacyReviewPosterKey(key)
    const legacy = current.find(part => part.key === legacyKey)
    const fields = independentReviewPosterFields(key)
    const missing = fields.filter(field => !current.some(part => part.key === field.key))
    const defaults = (block.defaults || {}) as Record<string, unknown> & { contentKeys?: string[] }
    if (!legacy && !missing.length && defaults.contentBinding === 'react') continue

    const legacySlot = fields.find(field => isStockReviewPoster(legacy?.textMore ?? undefined, field.image))
    const legacyImage = typeof legacy?.image === 'object' ? legacy.image?.id : legacy?.image
    const legacyMedia = legacySlot && legacyImage ? await payload.findByID({
      collection: 'media', id: legacyImage, depth: 0, overrideAccess: true, disableErrors: true,
    }) : null
    const importedStock = legacySlot && legacyMedia && typeof legacyMedia === 'object'
      && legacyMedia.description?.startsWith('cms-source:')
      && isStockReviewPoster(legacyMedia.description.slice('cms-source:'.length), legacySlot.image)
    const canMove = missing.some(field => field === legacySlot)
    const parts = [
      ...current.filter(part => part !== legacy),
      ...missing.map(({ key, title }) => ({
        key, title,
        ...(canMove && legacySlot?.key === key && legacyImage && !importedStock ? { image: legacyImage } : {}),
      })),
    ]
    await payload.update({
      collection: 'blocks', id: block.id, overrideAccess: true,
      data: {
        parts,
        defaults: {
          ...defaults,
          contentBinding: 'react',
          contentKeys: [...new Set([...(defaults.contentKeys || []).filter(key => key !== legacyKey), ...fields.map(field => field.key)])],
          ...(legacy && !canMove ? {
            legacyReviewPoster: { ...legacy, image: legacyImage },
          } : {}),
        },
      },
    })
  }
}
