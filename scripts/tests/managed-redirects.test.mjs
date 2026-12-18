import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { managedRedirect, refreshManagedRedirects } from '../../src/lib/managed-redirects.ts'

// Заглушка реестра: таймауты и зависания воспроизводим локально, без внешней сети.
let mode = 'ok'
let rules = []
let requests = 0

const server = http.createServer((request, response) => {
  requests++
  if (mode === 'ok') return response.end(JSON.stringify({ rules }))
  if (mode === '500') {
    response.statusCode = 500
    return response.end('registry is down')
  }
  if (mode === 'slow-body') {
    const body = JSON.stringify({ rules })
    response.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) })
    response.write(body.slice(0, 10))
    return void setTimeout(() => { try { response.end(body.slice(10)) } catch {} }, 3000)
  }
  // silent: соединение принято, ответа не будет никогда.
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
process.env.REDIRECT_REGISTRY_URL = `http://127.0.0.1:${server.address().port}/api/pages/redirects`
// В браузерных прогонах CI стоит fixture-флаг, который выключает managed-переадресации.
delete process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG

after(() => { server.closeAllConnections(); server.close() })

const registry = [
  { source: '/catalog/swened-135', target: '/catalog/sweden-135' },
  { source: '/catalog/modulnye-doma/product/barnhouse-115', target: '/catalog/barnhouse-115' },
  { source: '/catalog/dachi/page/2', target: '/catalog?param1=1&param2=2&other=3' },
]

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function timed(run) {
  const start = performance.now()
  const value = await run()
  return { value, ms: performance.now() - start }
}

async function until(check, timeout = 3000) {
  const start = performance.now()
  while (performance.now() - start < timeout) {
    if (await check()) return true
    await sleep(25)
  }
  return false
}

test('холодный старт с зависшим телом: страница не ждёт реестр', async () => {
  mode = 'slow-body'
  requests = 0
  const page = await timed(() => managedRedirect(new URL('https://avgst.ru/catalog/swened-135?yclid=123')))
  assert.equal(page.value, null, 'при отсутствии снимка managed-переадресации не применяются')
  assert.ok(page.ms < 50, `страница ждала ${page.ms.toFixed(1)} мс`)
  assert.ok(await until(() => requests > 0, 1000), 'первое обновление должно стартовать фоном')
  const update = await timed(() => refreshManagedRedirects())
  assert.ok(update.ms >= 1900 && update.ms < 2600, `обновление завершилось за ${update.ms.toFixed(0)} мс`)
  assert.equal(await managedRedirect(new URL('https://avgst.ru/catalog/swened-135')), null)
  console.log(`[test] холодный старт: запрос ${page.ms.toFixed(1)} мс, зависшее обновление ${update.ms.toFixed(0)} мс`)
})

test('рабочий снимок отдаёт переадресации, не трогая сеть', async () => {
  mode = 'ok'
  rules = registry
  requests = 0
  await refreshManagedRedirects()
  const exact = await timed(() => managedRedirect(new URL('https://avgst.ru/catalog/swened-135?yclid=123')))
  assert.equal(exact.value?.href, 'https://avgst.ru/catalog/sweden-135?yclid=123')
  assert.equal((await managedRedirect(new URL('https://avgst.ru/catalog/modulnye-doma/product/barnhouse-115')))?.pathname, '/catalog/barnhouse-115')
  assert.equal((await managedRedirect(new URL('https://avgst.ru/catalog/dachi/page/2?param1=1&param2=2&other=3&utm_source=x')))?.href, 'https://avgst.ru/catalog?utm_source=x')
  assert.ok(exact.ms < 50, `путь запроса занял ${exact.ms.toFixed(1)} мс`)
  console.log(`[test] путь запроса по снимку ${exact.ms.toFixed(1)} мс`)
})

test('ошибка 500 сохраняет снимок и пишет одну строку лога без URL', async () => {
  mode = '500'
  requests = 0
  const lines = []
  const warn = console.warn
  console.warn = (...args) => { lines.push(args.join(' ')) }
  try {
    const update = await timed(() => refreshManagedRedirects())
    assert.ok(update.ms < 2000, `ошибка завершилась за ${update.ms.toFixed(0)} мс`)
    assert.equal(lines.length, 1, `строк лога: ${lines.length}`)
    assert.ok(!/https?:\/\//.test(lines[0]), `лог содержит URL: ${lines[0]}`)
  } finally {
    console.warn = warn
  }
  assert.equal((await managedRedirect(new URL('https://avgst.ru/catalog/swened-135')))?.pathname, '/catalog/sweden-135')
})

test('зависший реестр при рабочем снимке не задерживает страницу', async () => {
  mode = 'slow-body'
  requests = 0
  const update = refreshManagedRedirects()
  const page = await timed(() => managedRedirect(new URL('https://avgst.ru/catalog/swened-135?yclid=123')))
  assert.equal(page.value?.pathname, '/catalog/sweden-135')
  assert.ok(page.ms < 50, `страница ждала ${page.ms.toFixed(1)} мс`)
  const finished = await timed(() => update)
  assert.ok(finished.ms >= 1900 && finished.ms < 2600, `обновление завершилось за ${finished.ms.toFixed(0)} мс`)
  assert.equal((await managedRedirect(new URL('https://avgst.ru/catalog/swened-135')))?.pathname, '/catalog/sweden-135')
  console.log(`[test] зависшая заглушка: страница ${page.ms.toFixed(1)} мс, обновление ${finished.ms.toFixed(0)} мс`)
})

test('сервер принимает соединение и молчит: обновление обрывается по пределу', async () => {
  mode = 'silent'
  requests = 0
  const update = await timed(() => refreshManagedRedirects())
  assert.equal(update.value, undefined, 'ошибка обновления не пробрасывается наружу')
  assert.ok(update.ms >= 1900 && update.ms < 2600, `обновление завершилось за ${update.ms.toFixed(0)} мс`)
  const page = await timed(() => managedRedirect(new URL('https://avgst.ru/catalog/swened-135')))
  assert.equal(page.value?.pathname, '/catalog/sweden-135', 'снимок сохранился после зависшего обновления')
  assert.ok(page.ms < 50)
  console.log(`[test] молчащая заглушка: обновление ${update.ms.toFixed(0)} мс, страница ${page.ms.toFixed(1)} мс`)
})

test('после 500 реестр опрашивается повторно через 5 с и снимок обновляется', async () => {
  mode = '500'
  requests = 0
  await refreshManagedRedirects()
  assert.equal((await managedRedirect(new URL('https://avgst.ru/catalog/swened-135')))?.pathname, '/catalog/sweden-135')
  assert.equal(await managedRedirect(new URL('https://avgst.ru/catalog/doma')), null)

  mode = 'ok'
  rules = [...registry, { source: '/catalog/doma', target: '/catalog?tech=modular' }]
  requests = 0
  await sleep(5200)
  const startedAt = performance.now()
  const page = await timed(() => managedRedirect(new URL('https://avgst.ru/catalog/doma?tfc_query[dachi]=1')))
  assert.equal(page.value, null, 'до повторного опроса отдаётся старый снимок')
  assert.ok(page.ms < 50)
  assert.ok(await until(async () => (await managedRedirect(new URL('https://avgst.ru/catalog/doma?tfc_query[dachi]=1')))?.searchParams.get('tech') === 'modular'), 'повторное обновление не подхватило новые правила')
  assert.equal(requests > 0, true)
  console.log(`[test] повторный опрос после ошибки: страница ${page.ms.toFixed(1)} мс, снимок обновился через ${(performance.now() - startedAt).toFixed(0)} мс`)
})
