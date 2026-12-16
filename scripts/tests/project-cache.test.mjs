import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CMS_TAGS } from '../../src/lib/cms/tags.ts'
import { resolveProjectBuilt } from '../../src/lib/catalog/project-built.ts'
import { resolveProjectExteriors, resolveProjectInteriors } from '../../src/lib/catalog/project-exteriors.ts'
import { resolveProjectNextSteps } from '../../src/lib/catalog/project-next-steps.ts'
import { resolveProjectPlans } from '../../src/lib/catalog/project-plans.ts'
import { resolveProjectConfigurations } from '../../src/lib/catalog/project-configurations.ts'
import { getProjectPageOrder } from '../../src/lib/catalog/page-order.ts'
import { readProjectReactions } from '../../src/lib/reactions.ts'

// Next caches tagged fetches inside its own runtime, so the mock can only prove
// the options each read passes; deduplication itself is checked on the stand.
const projectPageOrder = ['ProjectExteriors', 'ProjectPlans', 'ProjectInteriors', 'ProjectBuilt', 'MortgageCalculator', 'ProjectConfig', 'ReadyHomeOffer', 'ProjectNextSteps', 'ProjectSimilar', 'contactsSection']

const reads = [
  { name: 'built', endpoint: '/api/projects/built', tags: ['projects'], payload: { items: [{ type: 'photo', image: '/media/built.jpg' }] }, resolve: () => resolveProjectBuilt('barnhouse-115') },
  { name: 'exteriors', endpoint: '/api/projects/exteriors', tags: ['projects'], payload: { images: ['/media/exterior.jpg'] }, resolve: () => resolveProjectExteriors('barnhouse-115') },
  { name: 'interiors', endpoint: '/api/projects/interiors', tags: ['projects'], payload: { images: ['/media/interior.jpg'] }, resolve: () => resolveProjectInteriors('barnhouse-115') },
  { name: 'next-steps', endpoint: '/api/projects/next-steps', tags: ['projects'], payload: { settings: { enabled: true, visitEnabled: true, secondaryEnabled: true, order: 'visit-first' } }, resolve: () => resolveProjectNextSteps('barnhouse-115') },
  { name: 'plans', endpoint: '/api/projects/plans', tags: ['projects'], payload: { variants: [] }, resolve: () => resolveProjectPlans('barnhouse-115') },
  { name: 'configurations', endpoint: '/api/projects/configurations', tags: ['projects', 'prices', 'blocks'], payload: { configurations: [], technologyBadge: 'panel' }, resolve: () => resolveProjectConfigurations('barnhouse-115') },
  { name: 'page-order', endpoint: '/api/projects/page-order', tags: ['projects', 'pages'], payload: { order: projectPageOrder }, resolve: () => getProjectPageOrder('barnhouse-115') },
]

const reactionsEndpoint = '/api/projects/reactions'
const payloads = Object.fromEntries([...reads.map(read => [read.endpoint, read.payload]), [reactionsEndpoint, { likes: 1, shares: 2, liked: false }]])

function setup(t) {
  const calls = []
  const fetch = globalThis.fetch, info = console.info, warn = console.warn
  const env = Object.fromEntries(['CMS_SITE_API_KEY', 'CMS_PUBLIC_URL', 'BROWSER_DIAGNOSTICS_FIXTURE_CATALOG', 'CMS_REQUEST_LOGS'].map(key => [key, process.env[key]]))
  process.env.CMS_SITE_API_KEY = 'test-key'
  process.env.CMS_PUBLIC_URL = 'https://cms.example.test'
  delete process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG
  delete process.env.CMS_REQUEST_LOGS
  console.info = console.warn = () => {}
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(url).pathname
    assert.ok(path in payloads, `unexpected CMS request ${path}`)
    calls.push({ path, init })
    return { ok: true, status: 200, json: async () => payloads[path] }
  }
  t.after(() => {
    globalThis.fetch = fetch; console.info = info; console.warn = warn
    for (const [key, value] of Object.entries(env)) { if (value === undefined) delete process.env[key]; else process.env[key] = value }
  })
  return { calls }
}

for (const read of reads) {
  test(`${read.name} reads its CMS endpoint through the 30s tag cache`, async t => {
    const { calls } = setup(t)
    await read.resolve()
    assert.equal(calls.length, 1)
    const { init } = calls[0]
    assert.equal(init.cache, undefined, 'a no-store read would ignore the tags')
    assert.equal(init.next?.revalidate, 30)
    assert.deepEqual(init.next?.tags, read.tags)
    for (const tag of init.next.tags) assert.ok(CMS_TAGS.includes(tag), `${tag} is not a CMS tag`)
    assert.ok(init.signal instanceof AbortSignal, 'the fetch timeout must survive the cache change')
  })
}

test('five sequential project page renders keep one cache signature per read while reactions keep reading CMS', async t => {
  const { calls } = setup(t)
  for (let render = 0; render < 5; render++) {
    for (const read of reads) await read.resolve()
    await readProjectReactions('barnhouse-115')
  }
  // Node's fetch is not Next's patched fetch, so every render reaches the mock.
  // Equal URL and options on all five calls is what makes Next reuse one entry;
  // "five renders, zero CMS calls" is measured on the stand, not here.
  for (const read of reads) {
    const endpointCalls = calls.filter(call => call.path === read.endpoint)
    assert.equal(endpointCalls.length, 5, `${read.name} must request CMS once per uncached render`)
    for (const { init } of endpointCalls) {
      assert.equal(init.cache, undefined)
      assert.equal(init.next?.revalidate, 30)
      assert.deepEqual(init.next?.tags, read.tags)
    }
  }
  const reactionCalls = calls.filter(call => call.path === reactionsEndpoint)
  assert.equal(reactionCalls.length, 5)
  for (const { init } of reactionCalls) {
    assert.equal(init.cache, 'no-store')
    assert.equal(init.next, undefined)
  }
})

test('a pages change expires both page-order tags so the layout fallback cannot go stale', async t => {
  const pageOrder = reads.find(read => read.name === 'page-order')
  assert.deepEqual(pageOrder.tags, ['projects', 'pages'])
  const { calls } = setup(t)
  await pageOrder.resolve()
  const tags = calls[0].init.next.tags
  assert.ok(tags.includes('pages'), 'a page edit must invalidate the layout fallback')
  assert.ok(tags.includes('projects'), 'a blockOrder edit must invalidate the stored order')
})

test('every project section module tags only known CMS collections at revalidate 30', () => {
  const modules = ['page-order', 'project-built', 'project-configurations', 'project-exteriors', 'project-next-steps', 'project-plans']
  for (const module of modules) {
    const source = readFileSync(fileURLToPath(new URL(`../../src/lib/catalog/${module}.ts`, import.meta.url)), 'utf8')
    const blocks = [...source.matchAll(/revalidate: (\d+), tags: \[([^\]]+)\]/g)]
    assert.ok(blocks.length > 0, `${module} reads CMS without the tagged cache`)
    assert.ok(!source.includes("cache: 'no-store'"), `${module} still bypasses the cache`)
    for (const [, revalidate, list] of blocks) {
      assert.equal(Number(revalidate), 30, `${module} must match the catalog cache window`)
      for (const tag of list.match(/[a-z]+/g) || []) assert.ok(CMS_TAGS.includes(tag), `${module} uses unknown tag ${tag}`)
    }
  }
})
