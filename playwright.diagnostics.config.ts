import { defineConfig, devices } from '@playwright/test'

const production = process.env.DIAG_TARGET === 'production'
const baseURL = production ? 'https://avgst.ru' : process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000'

export default defineConfig({
  testDir: './diagnostics',
  testMatch: '**/*.spec.ts',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  workers: 2,
  // Ретраи не лечат эти падения и потому отключены: в 15:26Z цель молчала 11 минут
  // (повтор просто удвоил бы ожидание), а единственное падение 21:27Z пришлось на
  // пересоздание контейнера во время выпуска. Флаки, если появятся, видны в
  // diagnostics-results/summary.md строкой `Flaky:`.
  retries: 0,
  outputDir: 'diagnostics-results/artifacts',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'diagnostics-results/html', open: 'never' }],
    ['json', { outputFile: 'diagnostics-results/results.json' }],
    ['./diagnostics/reporter.ts'],
  ],
  use: {
    baseURL,
    actionTimeout: 12_000,
    navigationTimeout: 20_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'] } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 7'] } },
    { name: 'webkit-mobile', use: { ...devices['iPhone 13'] } },
  ],
  webServer: production ? undefined : {
    command: 'node scripts/start-diagnostic-server.mjs',
    url: baseURL + '/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
