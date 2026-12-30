/** Ключ сессии: в одной вкладке цель 404error уходит не больше одного раза. */
export const NOT_FOUND_GOAL_STORAGE_KEY = 'avgst:not-found-goal'

/**
 * Забирает право на единственную отправку в этой сессии.
 * Отметка ставится до отправки: повторный рендер и перезагрузка её видят.
 */
export function claimNotFoundGoal(storage: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  try {
    if (storage.getItem(NOT_FOUND_GOAL_STORAGE_KEY) !== null) return false
    storage.setItem(NOT_FOUND_GOAL_STORAGE_KEY, '1')
    return true
  } catch {
    return false
  }
}
