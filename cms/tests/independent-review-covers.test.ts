import assert from 'node:assert/strict'
import test from 'node:test'
import type { Payload } from 'payload'
import { ensureIndependentReviewCovers } from '../src/seed/ensure-independent-review-covers'

const key = 'independentReview'
const sharedKey = `${key}.content.0.children.0.children.0.children.1.children.0.image`
const title = { key: `${key}.content.title`, title: 'Заголовок', text: 'Текст редактора' }
const barn = `${key}.content.poster.vk-456240239.image`

function fixture(textMore: string, description = '') {
  const block = {
    id: 1, key,
    defaults: { contentBinding: 'react', contentKeys: [title.key, sharedKey] },
    parts: [title, { key: sharedKey, title: 'Изображение', image: 12, textMore }],
  }
  let updates = 0
  const payload = {
    find: async () => ({ docs: [block] }),
    findByID: async () => ({ id: 12, description }),
    update: async ({ data }: { data: Pick<typeof block, 'defaults' | 'parts'> }) => {
      updates++
      Object.assign(block, data)
    },
  } as unknown as Payload
  return { block, payload, updates: () => updates }
}

test('provisions four cover fields and carries a matched legacy upload to one slot', async () => {
  const { block, payload, updates } = fixture('https://avgst.ru/generated/webp/media/reviews/review-barn-1234567890abcdef.webp')
  await ensureIndependentReviewCovers(payload)
  await ensureIndependentReviewCovers(payload)
  assert.equal(updates(), 1)
  assert.deepEqual(block.parts[0], title)
  assert.equal(block.parts.filter(part => part.key.includes('.content.poster.')).length, 4)
  assert.deepEqual(block.parts.filter(part => 'image' in part).map(part => [part.key, part.image]), [[barn, 12]])
  assert(!block.defaults.contentKeys.includes(sharedKey))
})

test('leaves built-in covers in the site and archives a legacy upload with no known slot', async () => {
  const ambiguous = fixture('')
  await ensureIndependentReviewCovers(ambiguous.payload)
  assert(!ambiguous.block.parts.some(part => 'image' in part))
  assert.deepEqual(Reflect.get(ambiguous.block.defaults, 'legacyReviewPoster'), {
    key: sharedKey, title: 'Изображение', image: 12, textMore: '',
  })

  const stock = fixture('/media/reviews/review-barn.jpg', 'cms-source:https://avgst.ru/media/reviews/review-barn.jpg')
  await ensureIndependentReviewCovers(stock.payload)
  assert(!stock.block.parts.some(part => 'image' in part))
})
