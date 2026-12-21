import { defineConfig, devices } from "@playwright/test";

// Квиз читает вопросы из CMS на сервере, поэтому рядом с сайтом поднимается
// мини-CMS с опубликованным квизом. Ключ сайта нужен, чтобы страница вообще
// пошла за данными; сам мини-CMS отвечает только на два публичных адреса.
const cmsURL = "http://127.0.0.1:3101";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node scripts/e2e/quiz-cms.mjs",
      port: 3101,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "npx next dev -H localhost -p 3000",
      url: "http://localhost:3000/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        CMS_PUBLIC_URL: cmsURL,
        CMS_SITE_API_KEY: "e2e-local-key",
      },
    },
  ],
});
