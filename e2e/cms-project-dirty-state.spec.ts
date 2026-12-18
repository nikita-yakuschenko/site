import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
const enabled = Boolean(process.env.CMS_UI_TEST_EMAIL && process.env.CMS_UI_TEST_PASSWORD)
test.skip(!enabled, 'Use an explicitly designated local CMS test database and staff account')
let api: APIRequestContext
let cookies: Awaited<ReturnType<APIRequestContext['storageState']>>['cookies'] = []
// Own published project with a draft that takes the address another project owns
let target = 0, clashSlug = ''
const promptPrevented = (page: Page) => page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented })

test.beforeAll(async ({ playwright, baseURL }) => {
  if (!enabled) return
  expect(['localhost', '127.0.0.1']).toContain(new URL(baseURL!).hostname)
  api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL!).origin } })
  const login = await api.post('/api/users/login', { data: { email: process.env.CMS_UI_TEST_EMAIL, password: process.env.CMS_UI_TEST_PASSWORD } })
  expect(login.ok()).toBeTruthy()
  cookies = (await api.storageState()).cookies
  const published = (await (await api.get('/api/projects?limit=50&depth=0&draft=false')).json()).docs
  expect(published.length).toBeGreaterThan(0)
  clashSlug = published[0].slug
  // A fresh project keeps the draft diff to fields the test controls, so the counter stays deterministic
  const media = (await (await api.get('/api/media?limit=2&depth=0')).json()).docs
  expect(media.length).toBeGreaterThan(1)
  const slug = `dirty-state-${Date.now()}`
  const created = await api.post('/api/projects', { data: {
    name: 'Проверка несохранённых правок', slug, recordType: 'project',
    areaValue: 92, floorsValue: 2, bedrooms: 4, bathrooms: 2,
    technologyBadge: 'Каркасный', series: 'classic', hero_product: null,
    ...(media[0] ? { desktopImage: media[0].id } : {}),
    ...(media[1] ? { mobileImage: media[1].id } : {}),
    _status: 'published',
  } })
  expect(created.ok()).toBeTruthy()
  target = (await created.json()).doc.id
  // The cover and the hero slot repeat the owner's card; the address provides the rejected publish.
  // A draft lives in the versions table, so its address clash only surfaces when publishing.
  const draft = await api.patch(`/api/projects/${target}?draft=true`, { data: {
    slug: clashSlug, desktopImage: media[1].id, hero_product: 2, _status: 'draft',
  } })
  expect(draft.ok()).toBeTruthy()
})

test.afterAll(async () => {
  if (!api) return
  await api.delete(`/api/projects/${target}`)
  await api.dispose()
})

test.beforeEach(async ({ context }) => { await context.addCookies(cookies) })

async function openCard(page: Page) {
  await page.goto(`/collections/projects/${target}`)
  await page.waitForSelector('form[data-form-ready="true"]', { timeout: 60_000 })
  await page.waitForTimeout(2000)
}

test('a card with an unpublished draft opens without claiming unsaved changes', async ({ page }) => {
  await openCard(page)
  await expect(page.locator('#action-save-draft')).toBeDisabled()
  // The address, the cover and the hero slot differ; the draft stamp and the empty rows do not
  await expect(page.locator('.project-unpublished')).toContainText('Не опубликовано: 3')
  expect(await promptPrevented(page)).toBe(false)
})

test('a real edit enables Save and the leave warning', async ({ page }) => {
  await openCard(page)
  await expect(page.locator('#action-save-draft')).toBeDisabled()
  await page.locator('#field-areaValue').fill('93')
  await expect(page.locator('#action-save-draft')).toBeEnabled()
  await expect.poll(() => promptPrevented(page)).toBe(true)
})

test('a rejected publish of an untouched form leaves Save disabled and no leave warning', async ({ page }) => {
  await openCard(page)
  const rejected = page.waitForResponse(response => response.url().includes(`/api/projects/${target}`) && response.request().method() === 'PATCH' && response.status() === 400, { timeout: 60_000 })
  await page.locator('#action-save').click()
  await rejected
  await expect(page.locator('#action-save-draft')).toBeDisabled()
  await expect.poll(() => promptPrevented(page)).toBe(false)
})

test('a real edit keeps the leave warning after a rejected publish', async ({ page }) => {
  await openCard(page)
  await page.locator('#field-areaValue').fill('93')
  const rejected = page.waitForResponse(response => response.url().includes(`/api/projects/${target}`) && response.request().method() === 'PATCH' && response.status() === 400, { timeout: 60_000 })
  await page.locator('#action-save').click()
  await rejected
  // The response clears Payload's flag, but the edit exists only in the browser and stays unsaved
  await expect(page.locator('#action-save-draft')).toBeEnabled()
  await expect.poll(() => promptPrevented(page)).toBe(true)
})

test('reverting an edit to the loaded value removes the leave warning again', async ({ page }) => {
  await openCard(page)
  const area = page.locator('#field-areaValue')
  const loaded = await area.inputValue()
  await area.fill('93')
  await expect(page.locator('#action-save-draft')).toBeEnabled()
  await expect.poll(() => promptPrevented(page)).toBe(true)
  await area.fill(loaded)
  await expect(page.locator('#action-save-draft')).toBeDisabled()
  await expect.poll(() => promptPrevented(page)).toBe(false)
})
