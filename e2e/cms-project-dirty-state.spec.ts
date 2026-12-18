import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
const enabled = Boolean(process.env.CMS_UI_TEST_EMAIL && process.env.CMS_UI_TEST_PASSWORD)
test.skip(!enabled, 'Use an explicitly designated local CMS test database and staff account')
let api: APIRequestContext
let cookies: Awaited<ReturnType<APIRequestContext['storageState']>>['cookies'] = []
// Two published projects: the target, whose draft takes the address another project owns
let target = 0, savedSlug = ''
const promptPrevented = (page: Page) => page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented })

test.beforeAll(async ({ playwright, baseURL }) => {
  if (!enabled) return
  expect(['localhost', '127.0.0.1']).toContain(new URL(baseURL!).hostname)
  api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL!).origin } })
  const login = await api.post('/api/users/login', { data: { email: process.env.CMS_UI_TEST_EMAIL, password: process.env.CMS_UI_TEST_PASSWORD } })
  expect(login.ok()).toBeTruthy()
  cookies = (await api.storageState()).cookies
  const published = (await (await api.get('/api/projects?limit=50&depth=0&draft=false')).json()).docs
  expect(published.length).toBeGreaterThan(1)
  target = published[0].id
  savedSlug = published[0].slug
  // A draft lives in the versions table, so its address clash only surfaces when publishing
  const draft = await api.patch(`/api/projects/${target}?draft=true`, { data: { slug: published[1].slug, _status: 'draft' } })
  expect(draft.ok()).toBeTruthy()
})

test.afterAll(async () => {
  if (!api) return
  await api.patch(`/api/projects/${target}?draft=true`, { data: { slug: savedSlug, _status: 'draft' } })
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
  await expect(page.locator('.project-unpublished')).toContainText('Не опубликовано')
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
