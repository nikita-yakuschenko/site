'use client'

import dynamic from 'next/dynamic'
import type { QuizBlockProps } from './quiz-block'

// Квиз грузится отдельным чанком вместе со своими стилями. Без `ssr: false`
// CSS-файл попадает в критический путь страниц, где блока нет: главная
// импортирует BlockRenderer. На /quiz/modular QuizBlock импортируется прямо
// и рендерится на сервере.
const QuizBlock = dynamic(() => import('./quiz-block').then((module) => module.QuizBlock), {
  ssr: false,
  loading: () => null,
})

export function QuizBlockLazy(props: QuizBlockProps) {
  return <QuizBlock {...props} />
}
