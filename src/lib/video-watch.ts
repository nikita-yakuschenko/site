/** Порог цели `video_30s`: столько секунд ролик должен реально проиграть. */
export const VIDEO_GOAL_SECONDS = 30

/**
 * Сколько секунд реально проиграно к очередному `timeupdate`.
 *
 * Обычный шаг плеера — доли секунды, перемотка даёт большой скачок, и такой
 * шаг в счёт не идёт: цель считается по просмотру, а не по позиции ползунка.
 * Пауза и скрытая вкладка `timeupdate` не присылают вовсе.
 */
export function advanceWatched(last: number, next: number, played: number, maxStep = 1.5): number {
  const step = next - last
  return step > 0 && step <= maxStep ? played + step : played
}
