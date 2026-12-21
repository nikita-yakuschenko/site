import { expect, test, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

// CMS preview embedding: the parent origin must be the CMS origin allowed by frame-ancestors.
const CMS_ORIGIN = process.env.CMS_PREVIEW_FRAME_CMS_ORIGIN || 'http://localhost:3001'
const FOREIGN_ORIGIN = process.env.CMS_PREVIEW_FRAME_FOREIGN_ORIGIN || 'http://localhost:3002'
const SITE_ORIGIN = process.env.CMS_PREVIEW_FRAME_SITE_ORIGIN || 'http://127.0.0.1:3000'
const SHOTS = process.env.CMS_PREVIEW_FRAME_SCREENSHOT_DIR || path.join('diagnostics-results', 'cms-preview-frame')

// Loopback-to-loopback embedding asks for local network access in headless Chromium;
// the check hides the frame-ancestors assertion, which is what this test verifies.
test.use({ launchOptions: { args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults'] } })

const modes = [
  { key: 'block', route: '/factory-open-day?cmsPreview=1' },
  { key: 'page', route: '/about?cmsPreview=1' },
  { key: 'project', route: '/catalog/__draft?cmsPreview=1' },
  { key: 'configurations', route: '/cms-preview/configurations?cmsPreview=1' },
]

type Frame = { key: string; route: string }

function harness(origin: string, frames: Frame[]) {
  return `<!doctype html><html lang="ru"><head><script>
window.addEventListener('message', event => {
  if (event.data && event.data.type === 'avgst:preview-ready') {
    for (const frame of document.querySelectorAll('iframe')) if (frame.contentWindow === event.source) frame.dataset.ready = '1'
  }
})
</script></head><body style="margin:0;font:14px system-ui">
<h1 style="margin:16px">Превью CMS ${origin}</h1>
${frames.map(frame => `<iframe data-mode="${frame.key}" src="${SITE_ORIGIN}${frame.route}" style="display:block;width:100%;height:360px;margin:8px 0;border:1px solid #ccc"></iframe>`).join('')}
</body></html>`
}

async function openHarness(page: Page, parentOrigin: string, pathName: string, frames: Frame[]) {
  await page.route(`${parentOrigin}${pathName}`, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: harness(parentOrigin, frames) }))
  await page.goto(`${parentOrigin}${pathName}`)
}

test('CMS preview loads every mode; regular pages stay blocked', async ({ page, request }) => {
  await mkdir(SHOTS, { recursive: true })

  const preview = await request.get(`${SITE_ORIGIN}/about?cmsPreview=1`)
  const previewHeaders = preview.headers()
  const policy = previewHeaders['content-security-policy'] || ''
  expect(policy).toContain(`frame-ancestors ${CMS_ORIGIN}`)
  expect(policy).not.toContain('*')
  expect(previewHeaders['x-frame-options']).toBeUndefined()

  for (const mode of modes) {
    const response = await request.get(`${SITE_ORIGIN}${mode.route}`)
    expect(response.status(), mode.route).toBe(200)
    const headers = response.headers()
    expect(headers['content-security-policy'], mode.route).toContain(`frame-ancestors ${CMS_ORIGIN}`)
    expect(headers['x-frame-options'], mode.route).toBeUndefined()
  }

  const normal = await request.get(`${SITE_ORIGIN}/about`)
  expect(normal.headers()['x-frame-options']).toBe('DENY')

  await openHarness(page, CMS_ORIGIN, '/preview-harness', modes)
  for (const mode of modes) {
    const frameLocator = page.locator(`iframe[data-mode="${mode.key}"]`)
    await expect(frameLocator).toHaveAttribute('data-ready', '1', { timeout: 20_000 })
    const frame = await (await frameLocator.elementHandle())?.contentFrame()
    expect(frame).not.toBeNull()
    expect(new URL(frame!.url()).pathname).toBe(mode.route.split('?')[0])
    const text = (await frame!.locator('body').innerText()).trim()
    expect(text.length).toBeGreaterThan(20)
    await frameLocator.screenshot({ path: path.join(SHOTS, `${mode.key}.png`) })
  }
  await page.screenshot({ path: path.join(SHOTS, 'all-modes.png'), fullPage: true })

  const refusals: string[] = []
  page.on('console', message => { if (/frame-ancestors|X-Frame-Options|Refused to (?:frame|display)/i.test(message.text())) refusals.push(message.text()) })

  await openHarness(page, FOREIGN_ORIGIN, '/foreign-harness', modes)
  await page.waitForTimeout(2500)
  for (const mode of modes) await expect(page.locator(`iframe[data-mode="${mode.key}"]`)).not.toHaveAttribute('data-ready', '1')
  expect(refusals.length).toBeGreaterThan(0)
  await page.screenshot({ path: path.join(SHOTS, 'foreign-origin-blocked.png'), fullPage: true })

  refusals.length = 0
  await openHarness(page, CMS_ORIGIN, '/blocked-harness', [{ key: 'normal', route: '/about' }])
  await page.waitForTimeout(2500)
  await expect(page.locator('iframe[data-mode="normal"]')).not.toHaveAttribute('data-ready', '1')
  expect(refusals.length).toBeGreaterThan(0)
  await page.screenshot({ path: path.join(SHOTS, 'normal-page-blocked.png'), fullPage: true })
})
