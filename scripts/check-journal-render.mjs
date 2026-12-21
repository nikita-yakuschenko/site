import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { spawn } from 'node:child_process'

// Проверяет именно собранный standalone-бандл: unit-тесты через tsx не видят,
// как webpack разворачивает импорт next/dist/compiled/node-html-parser.
const workspace = path.resolve(process.argv[2] || process.cwd())
const article = 'skolko-vremeni-stroitsya-karkasnii-dom'
const server = path.join(workspace, '.next/standalone/server.js')
const database = path.join(workspace, 'data/journal.sqlite')
if (!fs.existsSync(server)) throw new Error('Нет .next/standalone/server.js: сначала npm run build')
if (!fs.existsSync(database)) throw new Error('Нет data/journal.sqlite')

// Как в образе: static и public лежат рядом с сервером.
for (const asset of ['public', '.next/static']) {
  const link = path.join(workspace, '.next/standalone', asset)
  if (!fs.existsSync(link)) fs.symlinkSync(path.join(workspace, asset), link, 'junction')
}

const allocation = http.createServer()
await new Promise(resolve => allocation.listen(0, '127.0.0.1', resolve))
const port = allocation.address().port
await new Promise(resolve => allocation.close(resolve))
const base = `http://127.0.0.1:${port}`

const child = spawn(process.execPath, [server], {
  cwd: workspace,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    HOSTNAME: '127.0.0.1',
    NEXT_TELEMETRY_DISABLED: '1',
    JOURNAL_DB_PATH: database,
    // Рендер журнала не должен зависеть от живого CMS: в CI каталог — фикстуры.
    CMS_PUBLIC_URL: process.env.CMS_PUBLIC_URL || 'http://127.0.0.1:9',
    BROWSER_DIAGNOSTICS_FIXTURE_CATALOG: process.env.BROWSER_DIAGNOSTICS_FIXTURE_CATALOG || '1',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let log = ''
child.stdout.on('data', chunk => { log += chunk })
child.stderr.on('data', chunk => { log += chunk })

// Node fetch не даёт подменить Host, а от него зависит выбор сегмента сайта.
function request(pathname, host) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: pathname, headers: host ? { host } : {} }, res => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', chunk => { body += chunk })
      res.on('end', () => resolve({ status: res.statusCode, body, location: res.headers.location }))
    })
    req.on('error', reject)
    req.end()
  })
}

try {
  let ready = false
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) break
    try {
      if ((await request('/api/health')).status === 200) { ready = true; break }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  if (!ready) throw new Error(`Собранный сервер не поднялся\n${log.slice(-2000)}`)

  const home = await request('/')
  if (home.status !== 200) throw new Error(`/ ответил ${home.status}\n${log.slice(-2000)}`)
  const page = await request(`/journal/${article}`)
  if (page.status !== 200) throw new Error(`/journal/${article} ответил ${page.status}\n${log.slice(-2000)}`)
  if (!page.body.includes('journal-imported-body')) throw new Error('Статья отдала 200 без тела статьи')

  // Журнал индексируется только на основном хосте: на msk те же статьи — дубли,
  // поэтому там они закрыты в meta robots и выпадают из карты сайта.
  const journalPages = ['/journal', '/journal/topic/technology', `/journal/${article}`]
  const counts = {}
  for (const host of ['avgst.ru', 'msk.avgst.ru']) {
    const indexable = host === 'avgst.ru'
    for (const pathname of journalPages) {
      const target = await request(pathname, host)
      if (target.status !== 200) throw new Error(`${host} ${pathname} ответил ${target.status}\n${log.slice(-2000)}`)
      const robots = /<meta name="robots" content="([^"]+)"/.exec(target.body)?.[1]
      const expected = indexable ? 'index, follow' : 'noindex, follow'
      if (robots !== expected) throw new Error(`${host} ${pathname}: robots "${robots}", ожидалось "${expected}"`)
    }
    const map = await request('/sitemap.xml', host)
    if (map.status !== 200) throw new Error(`${host} /sitemap.xml ответил ${map.status}`)
    const blocks = map.body.split('<url>').slice(1)
    const journalBlocks = blocks.filter(block => /<loc>[^<]*\/journal/.test(block))
    counts[host] = {
      total: blocks.length,
      journal: journalBlocks.length,
      journalLastmod: journalBlocks.filter(block => block.includes('<lastmod>')).length,
    }
  }
  if (counts['avgst.ru'].journal !== 320) throw new Error(`avgst.ru sitemap: журнальных адресов ${counts['avgst.ru'].journal}, ожидалось 320`)
  if (counts['avgst.ru'].journalLastmod !== 311) throw new Error(`avgst.ru sitemap: lastmod у ${counts['avgst.ru'].journalLastmod} журнальных адресов, ожидалось 311`)
  if (counts['msk.avgst.ru'].journal !== 0) throw new Error(`msk.avgst.ru sitemap: остались журнальные адреса (${counts['msk.avgst.ru'].journal})`)
  if (counts['msk.avgst.ru'].total !== counts['avgst.ru'].total - 320) throw new Error(`msk.avgst.ru sitemap: ${counts['msk.avgst.ru'].total} адресов вместо ${counts['avgst.ru'].total - 320}`)

  // Старые адреса блога ведут в журнал на том же хосте; неизвестный слаг — 404,
  // иначе робот уходит по 307 на мёртвые страницы old.avgst.ru.
  for (const host of ['avgst.ru', 'msk.avgst.ru']) {
    for (const prefix of ['/tpost', '/articles/tpost', '/articles']) {
      const legacy = await request(`${prefix}/0123456789-${article}`, host)
      const location = legacy.location && new URL(legacy.location, `https://${host}`)
      if (legacy.status !== 301 || location?.host !== host || location?.pathname !== `/journal/${article}`) {
        throw new Error(`${host} ${prefix}: старый адрес отдал ${legacy.status} ${legacy.location}`)
      }
    }
    for (const prefix of ['/tpost', '/articles/tpost', '/articles']) {
      const missing = await request(`${prefix}/0000000000-nesushchestvuyushchiy-slag`, host)
      if (missing.status !== 404 || missing.location) throw new Error(`${host} ${prefix}: неизвестный старый адрес отдал ${missing.status} ${missing.location}`)
    }
  }

  console.log(`journal render OK: / ${home.status}, /journal/${article} ${page.status}, sitemap avgst ${counts['avgst.ru'].total} / msk ${counts['msk.avgst.ru'].total}`)
} finally {
  child.kill('SIGTERM')
}
