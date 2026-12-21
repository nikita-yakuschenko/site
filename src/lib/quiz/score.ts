import type { PublicQuiz, QuizResult, QuizResultRule, QuizSelections } from './types'

/**
 * Баллы квиза.
 *
 * Каждый выбранный вариант добавляет свой `weight` в общий счёт и в счёт
 * каждого тега варианта. Правило результата срабатывает, когда сумма баллов
 * по его тегам (для правила без тегов — общий счёт) не меньше `minScore`.
 * Из сработавших правил побеждает старшее по `priority`, затем по `minScore`.
 */
export type QuizScore = {
  total: number
  byTag: Record<string, number>
}

export type QuizOutcome = QuizResult & {
  /** Правило, которое выбрало результат; null — сработал запасной вариант. */
  rule: QuizResultRule | null
  score: QuizScore
}

function weightOf(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 1
}

export function scoreQuiz(quiz: Pick<PublicQuiz, 'questions'>, selections: QuizSelections): QuizScore {
  const byTag: Record<string, number> = {}
  let total = 0
  for (const question of quiz.questions) {
    const chosen = selections[question.key]
    if (typeof chosen !== 'string') continue
    const option = question.options.find(item => item.value === chosen)
    if (!option) continue
    const weight = weightOf(option.weight)
    total += weight
    for (const tag of option.tags) byTag[tag] = (byTag[tag] ?? 0) + weight
  }
  return { total, byTag }
}

export function ruleScore(rule: Pick<QuizResultRule, 'tags'>, score: QuizScore) {
  if (!rule.tags.length) return score.total
  return [...new Set(rule.tags)].reduce((sum, tag) => sum + (score.byTag[tag] ?? 0), 0)
}

export function resolveQuizResult(quiz: Pick<PublicQuiz, 'questions' | 'result'>, selections: QuizSelections): QuizOutcome {
  const score = scoreQuiz(quiz, selections)
  const rule = quiz.result.rules
    .filter(item => ruleScore(item, score) >= item.minScore)
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (b.minScore ?? 0) - (a.minScore ?? 0))[0]
  if (!rule) return { ...quiz.result.fallback, rule: null, score }
  return { title: rule.title, text: rule.text, cta: rule.cta, rule, score }
}
