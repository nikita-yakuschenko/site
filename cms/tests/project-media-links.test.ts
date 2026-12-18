import assert from 'node:assert/strict'
import test from 'node:test'
import type { PayloadRequest } from 'payload'
import type { CatalogProject } from '../../src/lib/catalog/types'
import type { Project } from '../src/payload-types'
import { buildMediaFileIndex, fileNameFromValue, resolveMediaFileId } from '../src/config/project-media-links'
import { vkOfferPictures } from '../src/config/catalog-vk-yml'
import { projectCatalogEndpoint } from '../src/collections/project-catalog-endpoint'
import { sampleProjectMedia } from '../src/seed/ensure-site-structure'

const index = buildMediaFileIndex([
  { id: 3, filename: '01-abc.webp', url: '/api/media/file/01-abc.webp' },
  { id: 4, filename: 'hero-mobile-x.webp', url: '/api/media/file/hero-mobile-x.webp' },
  { id: 9, filename: 'renamed.webp', url: '/api/media/file/original.webp' },
])

test('media link resolves absolute, relative and size-suffixed URLs', () => {
  assert.equal(resolveMediaFileId('http://localhost:3001/api/media/file/01-abc.webp', index), 3)
  assert.equal(resolveMediaFileId('/api/media/file/01-abc.webp', index), 3)
  assert.equal(resolveMediaFileId('http://localhost:3001/api/media/file/01-abc-320x320.webp', index), 3)
  assert.equal(resolveMediaFileId('/api/media/file/original.webp', index), 9)
})

test('media link leaves unknown, broken and thumbnail-only values unresolved', () => {
  assert.equal(resolveMediaFileId('/api/media/file/missing.webp', index), null)
  assert.equal(resolveMediaFileId('http://[broken', index), null)
  assert.equal(resolveMediaFileId('', index), null)
  assert.equal(fileNameFromValue('/api/media/file/only-thumb-320x320.webp'), 'only-thumb-320x320.webp')
  assert.equal(resolveMediaFileId('/api/media/file/only-thumb-320x320.webp', index), null)
})

test('catalog endpoint returns image as a URL string and omits the key without a picture', async () => {
  const previousKey = process.env.CMS_SITE_API_KEY
  const previousUrl = process.env.CMS_PUBLIC_URL
  process.env.CMS_SITE_API_KEY = 'test-site-key-0123456789-0123456789'
  process.env.CMS_PUBLIC_URL = 'http://localhost:3001'
  try {
    const project = {
      id: 1, code: 'P-1', importKey: 'catalog:draft', slug: 'draft', name: 'Дом', recordType: 'project',
      areaValue: 1, floorsValue: 1, bedrooms: 1, bathrooms: 1, technologyBadge: 'Модульный', series: 'modular',
      desktopImage: null, imageUrl: null, mobileImage: null, mobileImageUrl: null,
      about: [
        { title: 'О проекте', text: 'Текст', image: 'http://localhost:3001/api/media/file/old.webp', imageMedia: { id: 5, url: '/api/media/file/new.webp' } },
        { title: 'Без фото', text: 'Текст', image: null, imageMedia: null },
        { title: 'Не перенесено', text: 'Текст', image: '/api/media/file/legacy.webp', imageMedia: null },
      ],
      exteriors: [], interiors: [], built: [], floorPlans: [],
    } as unknown as Project
    const calls: { collection: string; depth?: number }[] = []
    const req = {
      url: 'http://cms.test/api/projects/catalog?slug=draft',
      headers: new Headers({ authorization: 'Bearer test-site-key-0123456789-0123456789' }),
      payload: { find: async (args: { collection: string; depth?: number }) => { calls.push(args); return { docs: args.collection === 'projects' ? [project] : [] } } },
    } as unknown as PayloadRequest
    const response = await projectCatalogEndpoint.handler(req)
    // depth 0 would deliver an id instead of a media object, so the reader asks for depth 1.
    assert.equal(calls.find(call => call.collection === 'projects')?.depth, 1)
    const body = await response.json() as { items: { about: { image: unknown }[] }[] }
    assert.equal(body.items[0].about[0].image, 'http://localhost:3001/api/media/file/new.webp')
    assert.equal(typeof body.items[0].about[0].image, 'string')
    // No picture means no key at all, as before the relation existed.
    assert.ok(!('image' in body.items[0].about[1]))
    // An unmatched legacy value keeps the exact form it had before the relation existed.
    assert.equal(body.items[0].about[2].image, '/api/media/file/legacy.webp')
  } finally {
    if (previousKey === undefined) delete process.env.CMS_SITE_API_KEY
    else process.env.CMS_SITE_API_KEY = previousKey
    if (previousUrl === undefined) delete process.env.CMS_PUBLIC_URL
    else process.env.CMS_PUBLIC_URL = previousUrl
  }
})

test('опубликованная обложка приходит в каталог из своего поля, мобильная — из своего', async () => {
  const previousKey = process.env.CMS_SITE_API_KEY
  const previousUrl = process.env.CMS_PUBLIC_URL
  process.env.CMS_SITE_API_KEY = 'test-site-key-0123456789-0123456789'
  process.env.CMS_PUBLIC_URL = 'http://localhost:3001'
  try {
    const project = {
      id: 24, code: 'NOR-92', importKey: null, slug: 'norway-92', name: 'Норвегия 92', recordType: 'project', _status: 'published',
      hero_product: null, updatedAt: '2026-12-18T10:01:15.929Z', areaValue: 92, floorsValue: 1, bedrooms: 3, bathrooms: 2,
      technologyBadge: 'Панельно-каркасный', series: 'panel',
      desktopImage: { id: 1227, url: '/api/media/file/92169-mxstixdz-163e.webp' }, imageUrl: '/api/media/file/old-desktop.webp',
      mobileImage: { id: 187, url: '/api/media/file/mobile-10.webp' }, mobileImageUrl: '/api/media/file/old-mobile.webp',
      about: [], exteriors: [], interiors: [], built: [], floorPlans: [],
    } as unknown as Project
    const req = {
      url: 'http://cms.test/api/projects/catalog?slug=norway-92',
      headers: new Headers({ authorization: 'Bearer test-site-key-0123456789-0123456789' }),
      payload: { find: async ({ collection }: { collection: string }) => ({ docs: collection === 'projects' ? [project] : [] }) },
    } as unknown as PayloadRequest
    const response = await projectCatalogEndpoint.handler(req)
    const body = await response.json() as { items: { imageUrl: string; mobileImageUrl: string | null }[] }
    // Новая обложка доезжает до сайта только после публикации; поля не подменяют друг друга.
    assert.equal(body.items[0].imageUrl, 'http://localhost:3001/api/media/file/92169-mxstixdz-163e.webp')
    assert.equal(body.items[0].mobileImageUrl, 'http://localhost:3001/api/media/file/mobile-10.webp')
  } finally {
    if (previousKey === undefined) delete process.env.CMS_SITE_API_KEY
    else process.env.CMS_SITE_API_KEY = previousKey
    if (previousUrl === undefined) delete process.env.CMS_PUBLIC_URL
    else process.env.CMS_PUBLIC_URL = previousUrl
  }
})

test('vk feed takes the floor plan from the media relation', () => {
  const base = { id: 2, name: 'Дом', slug: 'dom', _status: 'published', technologyBadge: 'Модульный', areaValue: 1, bedrooms: 1, bathrooms: 1, floorsValue: 1, imageUrl: null } as unknown as Project
  const linked = vkOfferPictures({ ...base, floorPlans: [{ imageMedia: { id: 7, url: '/api/media/file/plan.webp' } }] } as unknown as Project, 'https://cms.avgst.ru')
  assert.deepEqual(linked, ['https://cms.avgst.ru/api/media/file/plan.webp'])
  assert.deepEqual(vkOfferPictures({ ...base, floorPlans: [{ image: null, imageMedia: null }] }, 'https://cms.avgst.ru'), [])
})

test('import writes media ids instead of text image URLs', () => {
  const source = { imageUrl: '/img/main.jpg', exteriors: ['/img/outside-1.jpg', '/img/outside-2.jpg'], floorPlans: ['/img/plan.jpg'], description: 'Текст' } as CatalogProject
  const file = (publicPath?: string | null) => !publicPath ? undefined : { id: publicPath === '/img/main.jpg' ? 11 : publicPath === '/img/plan.jpg' ? 12 : 13 }
  const data = sampleProjectMedia(source, file)
  assert.deepEqual(data.floorPlans, [{ imageMedia: 12 }])
  assert.deepEqual(data.about.map(row => row.imageMedia), [11, 13])
  assert.ok(data.about.every(row => !('image' in row)))
  assert.deepEqual(sampleProjectMedia(source, () => undefined).floorPlans, [{ imageMedia: null }])
})
