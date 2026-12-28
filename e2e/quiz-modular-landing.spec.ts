import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'

/**
 * Квиз-лендинг «Модульные дома».
 *
 * Вопросы, варианты и режим контактов страница читает из CMS на сервере, для
 * e2e её поднимает `scripts/e2e/quiz-cms.mjs` (`playwright.config.ts`).
 * Проекты каталога приходят тем же фикстурным провайдером, что и на главной:
 * без него CMS-чтение честно падает.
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

/**
 * Высота карточки в принятом виде. Значения сняты на эталонном хосте: шрифт
 * и переносы там дают на строку больше на узком экране, на этом — на две-три
 * десятых меньше. Поэтому проверяем главное: карточка не выросла ни на один
 * шаг (плюс один пиксель на округление) и не потеряла блок интерфейса.
 */
const acceptedCardHeight: Record<number, number> = { 390: 386.17, 768: 349.78, 1440: 351.03 }

async function prepare(page: Page) {
  const submissions: Record<string, unknown>[] = []
  await page.addInitScript(() => {
    const calls: unknown[][] = []
    Object.assign(window, { __metricaCalls: calls, ym: (...args: unknown[]) => { calls.push(args) } })
  })
  await page.route(/(?:mc\.yandex\.ru|roistat\.com|one2click\.ru|top-fwz1\.mail\.ru|\/api\/(?:views|reactions|consent)(?:\?|$))/, route => route.fulfill({ status: 204, body: '' }))
  // Ответ квиза принимает сервер; здесь только фиксируем тело и отдаём квитанцию,
  // чтобы не зависеть от CMS при проверке отправки.
  await page.route('**/api/quiz-response', async route => {
    const body = route.request().postDataJSON() as Record<string, unknown>
    submissions.push(body)
    await new Promise(resolve => setTimeout(resolve, 300))
    await route.fulfill({ json: { ok: true, stored: true, delivery: 'queued' } })
  })
  return submissions
}

async function openQuiz(page: Page) {
  await page.goto('/quiz/modular', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('html')).toHaveAttribute('data-app-hydrated', 'true')
  await page.locator('.mquiz__card').waitFor()
  await page.evaluate(() => document.fonts.ready)
  // Заголовок и лид теперь на стартовом экране квиза: вопросы открываются
  // после «Начать».
  await page.locator('.mquiz__start-btn').click()
  await expect(page.locator('.mquiz__layout')).toHaveAttribute('data-started', 'true')
}

async function cardHeight(page: Page) {
  const box = await page.locator('.mquiz__card').boundingBox()
  return Math.round((box?.height ?? 0) * 100) / 100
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

/** Четыре вопроса и экран контактов: ответы берутся первыми вариантами. */
async function answerAll(page: Page) {
  const quiz = page.locator('#quiz')
  for (const expected of ['Какая площадь', 'Есть ли у вас участок', 'Какую форму приобретения', 'Куда отправить расчёт']) {
    await quiz.locator('.mquiz__screen.is-active .mquiz__option').first().click()
    await expect(quiz.locator('.mquiz__screen.is-active .mquiz__title')).toContainText(expected)
  }
}

for (const width of [390, 768, 1440]) {
  test(`порядок разделов, высота карточки и отсутствие горизонтальной прокрутки на ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await prepare(page)
    await openQuiz(page)

    await assertSections(page)
    await expect(page.locator('.mquiz__title').first()).toContainText('Когда планируете')
    await expect(page.locator('#projects .grid-3 article')).toHaveCount(6)
    await expect(page.locator('#projects article[data-card-accent]').first(), 'Одна карточка выделена цветом, как на главной').toBeVisible()

    // Карточка не раздувается на других шагах: все экраны лежат в одной ячейке
    // сетки, поэтому высота шага равна принятой.
    const heights: number[] = []
    for (let step = 0; step < 5; step += 1) {
      heights.push(await cardHeight(page))
      if (step < 4) await page.locator('#quiz .mquiz__screen.is-active .mquiz__option').first().click()
    }
    expect(new Set(heights).size, `Одна высота на всех шагах: ${heights.join(', ')}`).toBe(1)
    const accepted = acceptedCardHeight[width]!
    expect(heights[0], `Высота ${heights[0]} на ${width}px не больше принятой`).toBeLessThanOrEqual(accepted + 1)
    expect(heights[0], `Высота ${heights[0]} на ${width}px: блок интерфейса не потерян`).toBeGreaterThanOrEqual(accepted - 24)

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

test('квиз проходит пять шагов, «Назад» возвращает выбор, маска телефона и отправка работают', async ({ page }) => {
  const submissions = await prepare(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await openQuiz(page)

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

  await answerAll(page)
  await expect(step).toContainText('Шаг 5 из 5')

  await quiz.locator('#mquiz-name').fill('Тест Квиза')
  await quiz.locator('#mquiz-phone').fill('9123456789')
  await expect(quiz.locator('#mquiz-phone')).toHaveValue('+7 912 345-67-89')
  await quiz.getByRole('button', { name: 'Оставить заявку' }).click()

  await expect(step).toHaveText('Отправляем')
  await expect.poll(() => submissions.length).toBe(1)
  const sent = submissions[0]!
  expect(sent, 'Ответ уходит одним запросом с ключом попытки').toMatchObject({
    quiz: 'modulnye-doma',
    answers: [
      { key: 'term', value: 'В ближайшие 1–3 месяца' },
      { key: 'area', value: 'До 80 м²' },
      { key: 'plot', value: 'Да' },
      { key: 'payment', value: 'Свои средства' },
    ],
    contact: { name: 'Тест Квиза', phone: '+79123456789' },
    page: '/quiz/modular',
  })
  expect(sent.requestId).toMatch(/^[0-9a-f-]{36}$/)
  expect(typeof sent.durationMs).toBe('number')

  await expect(quiz.locator('.mquiz__feedback')).toContainText('Заявка принята')
  await expect(step).toHaveText('Готово')
  expect(submissions, 'Повторного запроса не было').toHaveLength(1)
})

test('после 502 повтор идёт с тем же requestId и доходит до подтверждения', async ({ page }) => {
  const requestIds: string[] = []
  let attempts = 0
  await page.route('**/api/quiz-response', async route => {
    attempts += 1
    requestIds.push((route.request().postDataJSON() as { requestId: string }).requestId)
    // Первая попытка — сбой приёмника, вторая — успех.
    await route.fulfill(attempts === 1
      ? { status: 502, json: { error: 'delivery-failed' } }
      : { json: { ok: true, stored: true, delivery: 'queued' } })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await openQuiz(page)

  const quiz = page.locator('#quiz')
  await answerAll(page)
  await quiz.locator('#mquiz-name').fill('Тест Повтора')
  await quiz.locator('#mquiz-phone').fill('9123456789')
  await quiz.getByRole('button', { name: 'Оставить заявку' }).click()

  await expect(quiz.getByRole('alert')).toContainText('Не удалось отправить')
  await expect(quiz.locator('.mquiz__step')).toContainText('Шаг 5 из 5')

  await quiz.getByRole('button', { name: 'Оставить заявку' }).click()
  await expect(quiz.locator('.mquiz__feedback')).toContainText('Заявка принята')
  await expect(quiz.locator('.mquiz__step')).toHaveText('Готово')

  expect(attempts).toBe(2)
  expect(requestIds[0]).toMatch(/^[0-9a-f-]{36}$/)
  expect(requestIds[1], 'Повтор — та же попытка, а не новая заявка').toBe(requestIds[0])
})

test('заявка, сохранённая без передачи менеджеру, говорит об этом на финале', async ({ page }) => {
  await page.route('**/api/quiz-response', route => route.fulfill({
    json: { ok: true, stored: true, delivery: 'failed' },
  }))
  await page.setViewportSize({ width: 390, height: 844 })
  await openQuiz(page)

  const quiz = page.locator('#quiz')
  await answerAll(page)
  await quiz.locator('#mquiz-name').fill('Тест Передачи')
  await quiz.locator('#mquiz-phone').fill('9123456789')
  await quiz.getByRole('button', { name: 'Оставить заявку' }).click()

  await expect(quiz.locator('.mquiz__feedback')).toContainText('Заявка сохранена')
  await expect(quiz.locator('.mquiz__step')).toHaveText('Готово')
})
