/**
 * Мини-CMS для e2e квиза.
 *
 * Next читает квиз на сервере, поэтому перехват запросов в браузере не
 * помогает: нужен настоящий HTTP-ответ. Сервер отдаёт ровно те два публичных
 * адреса, которые использует страница и приём ответов:
 *
 *   GET /api/blocks/content?key=quiz  → части блока, где `quiz.quiz` — slug
 *   GET /api/quizzes/feed?slug=…      → опубликованный квиз
 *
 * Остальное — 404: сайт штатно живёт без остального содержимого CMS.
 */
import { createServer } from 'node:http'

const port = Number(process.env.MOCK_CMS_PORT) || 3101

// Содержимое повторяет принятый квиз «Модульные дома»: заголовки, сообщения и
// варианты совпадают с текущей страницей, иначе вёрстка и тексты разъедутся.
const quiz = {
  slug: 'modulnye-doma',
  title: 'Модульные дома: расчёт стоимости',
  intro: { heading: 'Сколько будет стоить ваш дом?', text: 'Ответьте на 4 вопроса.' },
  questions: [
    {
      key: 'term',
      title: 'Когда планируете начать строительство?',
      message: 'В зависимости от сроков помогу выбрать наиболее подходящую технологию.',
      allowBack: true,
      options: [
        { label: 'В ближайшие 1–3 месяца', value: 'В ближайшие 1–3 месяца', tags: [], weight: 0 },
        { label: 'В течение 6 месяцев', value: 'В течение 6 месяцев', tags: [], weight: 0 },
        { label: 'В течение года', value: 'В течение года', tags: [], weight: 0 },
        { label: 'Пока смотрю варианты', value: 'Пока смотрю варианты', tags: [], weight: 0 },
      ],
    },
    {
      key: 'area',
      title: 'Какая площадь ближе?',
      message: 'Подберу проекты под желаемую площадь.',
      allowBack: true,
      options: [
        { label: 'До 80 м²', value: 'До 80 м²', tags: [], weight: 0 },
        { label: '80–120 м²', value: '80–120 м²', tags: [], weight: 0 },
        { label: 'Больше 120 м²', value: 'Больше 120 м²', tags: [], weight: 0 },
        { label: 'Нужна помощь с выбором', value: 'Нужна помощь с выбором', tags: [], weight: 0 },
      ],
    },
    {
      key: 'plot',
      title: 'Есть ли у вас участок?',
      message: 'Соберём генплан проекта и выполним посадку дома на вашем участке до начала строительства (3D-модель).',
      allowBack: true,
      options: [
        { label: 'Да', value: 'Да', tags: [], weight: 0 },
        { label: 'Нет', value: 'Нет', tags: [], weight: 0 },
      ],
    },
    {
      key: 'payment',
      title: 'Какую форму приобретения рассматриваете?',
      message: 'Поможем выбрать программу, соберём документы и получить одобрение в банке.',
      allowBack: true,
      options: [
        { label: 'Свои средства', value: 'Свои средства', tags: [], weight: 0 },
        { label: 'В ипотеку', value: 'В ипотеку', tags: [], weight: 0 },
        { label: 'Кредит', value: 'Кредит', tags: [], weight: 0 },
        { label: 'Пока не определился', value: 'Пока не определился', tags: [], weight: 0 },
      ],
    },
  ],
  result: {
    rules: [],
    fallback: { title: 'Подборка проектов', text: '', cta: null },
  },
  contact: { mode: 'onResult', heading: 'Куда отправить расчёт?', text: '' },
  analytics: { goal: '' },
}

const parts = [
  { key: 'quiz.heading', title: 'Сколько будет стоить ваш дом?', quiz: '' },
  { key: 'quiz.intro', text: 'Ответьте на 4 вопроса.', quiz: '' },
  { key: 'quiz.quiz', quiz: quiz.slug },
]

function send(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  response.end(JSON.stringify(body))
}

createServer((request, response) => {
  const url = new URL(request.url || '/', `http://127.0.0.1:${port}`)
  if (request.method !== 'GET') return send(response, 405, { error: 'method-not-allowed' })
  if (url.pathname === '/api/blocks/content' && url.searchParams.get('key') === 'quiz') {
    return send(response, 200, { parts })
  }
  if (url.pathname === '/api/quizzes/feed' && url.searchParams.get('slug') === quiz.slug) {
    return send(response, 200, { quiz })
  }
  return send(response, 404, { error: 'not-found' })
}).listen(port, '127.0.0.1', () => {
  console.log(`[e2e quiz cms] listening on http://127.0.0.1:${port}`)
})
