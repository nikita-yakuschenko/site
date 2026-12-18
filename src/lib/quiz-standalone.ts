/**
 * Тестовый квиз «Модульные дома» включается только на dev01.
 *
 * Флаг читается в runtime на каждом запросе: образ один и тот же, прод
 * запускается без флага, dev01 — с `QUIZ_STANDALONE_ENABLED=1`. Значение
 * сравнивается строго с `1`, чтобы случайное `true` или `0` не включало квиз.
 */
export function isQuizStandaloneEnabled(): boolean {
  return process.env.QUIZ_STANDALONE_ENABLED === '1'
}
