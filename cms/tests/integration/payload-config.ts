// tsx грузит модули в отдельном потоке, а его ответ не держит цикл событий: при
// --test-force-exit Node успевает выйти из процесса прямо во время импорта
// payload.config («unsettled top-level await», exit 13, ни один тест не запускается).
// Таймер держит цикл событий, поэтому медленная загрузка доходит до конца, а
// зависшая упирается в понятную ошибку вместо молчаливого выхода.
export async function loadPayloadConfig() {
  let guard: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      import('../../src/payload.config').then(module => module.default),
      new Promise<never>((_, reject) => {
        guard = setTimeout(() => reject(new Error('payload.config не загрузился за 60 с: загрузчик tsx не ответил')), 60_000)
      }),
    ])
  } finally {
    clearTimeout(guard)
  }
}
