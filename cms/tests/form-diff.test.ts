import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changedKeys, normalize } from '../src/components/admin/formDiff'

test('equal content compares equal regardless of key order, empty spellings and row ids', () => {
  const form = {
    id: 24,
    _status: 'draft',
    updatedAt: '2026-12-18T10:00:00.000Z',
    hero_product: 2,
    imageUrl: '',
    desktopImage: null,
    plans: [{ id: 'a1', label: 'Базовая' }],
    exteriors: [],
  }
  const saved = {
    _status: 'published',
    createdAt: '2026-01-01T00:00:00.000Z',
    hero_product: 2,
    desktopImage: null,
    plans: [{ label: 'Базовая', id: 'b9' }],
    exteriors: [],
  }
  assert.deepEqual(changedKeys(form, saved), [])
  assert.deepEqual(normalize(form), normalize(saved))
})

test('hero fields with empty, missing and filled values are reported by value', () => {
  const published = { hero_product: null, desktopImage: 188, imageUrl: 'https://example.test/old.jpg' }
  assert.deepEqual(changedKeys({ hero_product: 2, desktopImage: null, imageUrl: '' }, published), ['hero_product', 'desktopImage', 'imageUrl'])
  assert.deepEqual(changedKeys({ hero_product: null, desktopImage: 188, imageUrl: 'https://example.test/old.jpg' }, published), [])
})

test('uploaded media compares by id whether it arrives expanded or as an id', () => {
  const form = { desktopImage: 1227 }
  const expanded = { desktopImage: { id: 1227, filename: 'hero.webp', url: '/media/hero.webp' } }
  assert.deepEqual(changedKeys(form, expanded), [])
  assert.deepEqual(changedKeys(form, { desktopImage: 188 }), ['desktopImage'])
})

test('zero stays a real value instead of reading as empty', () => {
  assert.notDeepEqual(changedKeys({ bedrooms: 0 }, { bedrooms: null }), [])
  assert.notDeepEqual(changedKeys({ areaValue: 0 }, {}), [])
  assert.deepEqual(changedKeys({ bedrooms: 0 }, { bedrooms: 0 }), [])
})

test('nested content is compared by value, not by object identity', () => {
  const left = { plans: [{ rooms: [{ area: 12 }, { area: 18 }] }] }
  const right = { plans: [{ rooms: [{ area: 12 }, { area: 18 }] }] }
  assert.deepEqual(changedKeys(left, right), [])
  assert.deepEqual(changedKeys(left, { plans: [{ rooms: [{ area: 12 }, { area: 19 }] }] }), ['plans'])
})
