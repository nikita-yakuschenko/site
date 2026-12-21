import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'
import { captchaFixtureScript } from '../diagnostics/third-party-fixtures'
import { leadInputSchema } from '../src/lib/leads'

/**
 * Квиз-лендинг «Модульные дома».
 *
 * Проекты каталога приходят тем же провайдером, что и на главной. Для
 * локального прогона нужен фикстурный каталог — тот же, что использует
 * browser-release-quality: без него CMS-чтение честно падает.
 */
test.skip(
  process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG !== '1',
  'Требуется фикстурный каталог: BROWSER_DIAGNOSTICS_FIXTURE_CATALOG=1',
)

const sections = [
  { selector: '.modular-quiz-hero', name: 'Первый экран' },
  { selector: '#quiz .mquiz', name: 'Квиз' },
  { selector: '#projects', name: 'Популярные проекты' },
  { selector: '.exposition-visit', name: 'Не выбирайте дом по картинке' },
  { selector: '.mortgage-showcase', name: 'Кредитные продукты' },
  { selector: '.section--factory', name: 'Производство' },
  { selector: '#contacts', name: 'Контакты' },
]

async function prepare(page: Page) {
  const submissions: Record<string, unknown>[] = []
  await page.addInitScript(() => {
    const calls: unknown[][] = []
    Object.assign(window, { __metricaCalls: calls, ym: (...args: unknown[]) => { calls.push(args) } })
  })
  await page.route(/(?:mc\.yandex\.ru|roistat\.com|one2click\.ru|top-fwz1\.mail\.ru|\/api\/(?:views|reactions|consent)(?:\?|$))/, route => route.fulfill({ status: 204, body: '' }))
  await page.route('**/api/smartcaptcha-config', route => route.fulfill({ json: { siteKey: 'local-only' } }))
  await page.route('https://smartcaptcha.cloud.yandex.ru/**', route => route.fulfill({ contentType: 'application/javascript', body: captchaFixtureScript }))
  await page.route('**/next/leads', async route => {
    const body = route.request().postDataJSON()
    submissions.push(body)
    // Локальный приёмник: тот же контракт, что у сервера. До CMS не доходит.
    const parsed = leadInputSchema.safeParse(body)
    // Небольшая задержка оставляет видимым состояние «Отправляем».
    await new Promise(resolve => setTimeout(resolve, 400))
    await route.fulfill(parsed.success && parsed.data.captchaToken
      ? { json: { accepted: true, id: 'local-quiz-receipt' } }
      : { status: 400, json: { error: 'invalid-input' } })
  })
  return submissions
}

async function assertSections(page: Page) {
  const tops: number[] = []
  for (const section of sections) {
    const node = page.locator(section.selector).first()
    await expect(node, section.name).toBeVisible()
    tops.push(await node.evaluate(element => element.getBoundingClientRect().top + window.scrollY))
  }
  expect(tops, 'Разделы идут в порядке прототипа').toEqual([...tops].sort((a, b) => a - b))
}

for (const width of [390, 768, 1440]) {
  test(`порядок разделов и отсутствие горизонтальной прокрутки на ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await prepare(page)
    await page.goto('/quiz/modular', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveAttribute('data-app-hydrated', 'true')

    await assertSections(page)
    await expect(page.locator('.mquiz__title').first()).toContainText('Когда планируете')
    await expect(page.locator('#projects .grid-3 article')).toHaveCount(6)
    await expect(page.locator('#projects article[data-card-accent]').first(), 'Одна карточка выделена цветом, как на главной').toBeVisible()

    // Кнопка первого экрана ведёт к квизу, как в прототипе.
    await page.locator('.modular-quiz-hero .btn').click()
    await expect(page.locator('#quiz .mquiz')).toBeInViewport()

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, 'Нет горизонтальной прокрутки').toBeLessThanOrEqual(1)

    if (width === 390 || width === 1440) {
      // Прогон по странице запускает ленивые картинки и постер видео:
      // иначе на полном снимке часть медиа остаётся пустой рамкой.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
          window.scrollTo(0, y)
          await new Promise(resolve => setTimeout(resolve, 150))
        }
        window.scrollTo(0, 0)
        await new Promise(resolve => setTimeout(resolve, 400))
      })
      await page.waitForLoadState('load')

      const dir = 'test-results/quiz-modular'
      fs.mkdirSync(dir, { recursive: true })
      await page.screenshot({ path: `${dir}/${width}-full.png`, fullPage: true })
      for (const [name, selector] of [
        ['hero', '.modular-quiz-hero'],
        ['quiz', '#quiz'],
        ['projects', '#projects'],
        ['exposition', '.exposition-visit'],
        ['credit', '.mortgage-showcase'],
        ['factory', '.section--factory'],
        ['contacts', '#contacts'],
      ] as const) {
        await page.locator(selector).screenshot({ path: `${dir}/${width}-${name}.png` })
      }
    }
  })
}

test('квиз проходит четыре вопроса, «Назад» возвращает выбор и заявка доходит до приёмника', async ({ page }) => {
  const submissions = await prepare(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/quiz/modular', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('html')).toHaveAttribute('data-app-hydrated', 'true')

  const quiz = page.locator('#quiz')
  const activeTitle = quiz.locator('.mquiz__screen.is-active .mquiz__title')
  const step = quiz.locator('.mquiz__step')

  await expect(activeTitle).toContainText('Когда планируете')
  await expect(step).toContainText('Шаг 1 из 5')

  await quiz.locator('.mquiz__screen.is-active .mquiz__option').first().click()
  await expect(activeTitle).toContainText('Какая площадь')
  await expect(step).toContainText('Шаг 2 из 5')

  await quiz.getByRole('button', { name: 'Назад' }).click()
  await expect(activeTitle).toContainText('Когда планируете')
  await expect(step).toContainText('Шаг 1 из 5')
  await expect(quiz.locator('.mquiz__screen.is-active input:checked')).toHaveCount(1)

  for (const expected of ['Какая площадь', 'Есть ли у вас участок', 'Какую форму приобретения']) {
    await quiz.locator('.mquiz__screen.is-active .mquiz__option').first().click()
    await expect(activeTitle).toContainText(expected)
  }

  await quiz.locator('.mquiz__screen.is-active .mquiz__option').first().click()
  await expect(activeTitle).toContainText('Куда отправить расчёт')
  await expect(step).toContainText('Шаг 5 из 5')

  await quiz.locator('#mquiz-name').fill('Тест Квиза')
  await quiz.locator('#mquiz-phone').fill('9123456789')
  await quiz.getByRole('button', { name: 'Оставить заявку' }).click()

  await expect(step).toHaveText('Отправляем')
  await expect.poll(() => submissions.length).toBe(1)
  const sent = submissions[0] as Record<string, unknown>
  expect(sent).toMatchObject({
    name: 'Тест Квиза',
    phone: '+79123456789',
    siteId: 'corporate',
    pageId: 'quiz-modular',
    formId: 'quiz-modular',
    captchaToken: 'diagnostic-browser-fixture-token',
    consent: true,
  })
  expect(sent.meta).toMatchObject({
    quiz: 'modular',
    answers: {
      term: 'В ближайшие 1–3 месяца',
      area: 'До 80 м²',
      plot: 'Да',
      payment: 'Свои средства',
    },
  })
  expect(String(sent.message)).toContain('Когда планируете начать строительство?')

  await expect(quiz.locator('.mquiz__feedback')).toContainText('Заявка принята')
  await expect(step).toHaveText('Готово')
})

test('без настроенной проверки безопасности заявка не уходит и форма честно сообщает об ошибке', async ({ page }) => {
  let submissions = 0
  await page.route('**/next/leads', route => {
    submissions += 1
    return route.fulfill({ json: { accepted: true, id: 'unexpected' } })
  })
  await page.route('**/api/smartcaptcha-config', route => route.fulfill({ status: 503, json: { configured: false } }))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/quiz/modular', { waitUntil: 'domcontentloaded' })

  const quiz = page.locator('#quiz')
  for (let index = 0; index < 4; index += 1) {
    await quiz.locator('.mquiz__screen.is-active .mquiz__option').first().click()
  }
  await quiz.locator('#mquiz-name').fill('Тест Ошибки')
  await quiz.locator('#mquiz-phone').fill('9123456789')
  await quiz.getByRole('button', { name: 'Оставить заявку' }).click()

  await expect(quiz.getByRole('alert')).toContainText('Не удалось отправить')
  await expect(quiz.locator('.mquiz__step')).toContainText('Шаг 5 из 5')
  expect(submissions).toBe(0)
})
