/**
 * Заглушка приёмника заявок для тестового квиза.
 *
 * Никаких сетевых вызовов: заявка остаётся в браузере и пишется в консоль.
 * Заглушка вместо приёмника заявок: при включении квиза в рабочую навигацию
 * её заменяет сайтовый приёмник.
 */
export type MockQuizLead = {
  readonly answers: Readonly<Record<string, string>>
  readonly name: string
  readonly phone: string
  readonly consent: boolean
  readonly sourcePath: string
}

export async function submitMockQuizLead(lead: MockQuizLead) {
  await new Promise((resolve) => setTimeout(resolve, 300))
  console.info('[quiz/modular] тестовая заявка, никуда не отправлена:', lead)
  return { ok: true as const }
}
