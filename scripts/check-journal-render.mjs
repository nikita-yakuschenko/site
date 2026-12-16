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

async function request(pathname) {
  const response = await fetch(base + pathname, { redirect: 'manual' })
  const body = await response.text()
  return { status: response.status, body }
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

  console.log(`journal render OK: / ${home.status}, /journal/${article} ${page.status}`)
} finally {
  child.kill('SIGTERM')
}
