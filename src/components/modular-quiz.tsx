import { MODULAR_QUIZ } from '../lib/modular-quiz'
import { QuizBlock } from './quiz-block'

/**
 * Квиз «Модульные дома» из данных в коде.
 *
 * Разметка и поведение живут в `QuizBlock`: страница и блок из CMS рендерят
 * один и тот же вид. Временная обёртка, пока контент квиза не приходит из CMS.
 */
export function ModularQuiz() {
  return <QuizBlock quiz={MODULAR_QUIZ} />
}
