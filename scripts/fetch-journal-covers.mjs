// Разовая выгрузка обложек журнала с YouTube в public/journal-covers.
//
//   node scripts/fetch-journal-covers.mjs            # скачать недостающие
//   node scripts/fetch-journal-covers.mjs --dry-run  # только список id
//
// Скрипт прямой: без прокси, VPN и обходов. Запускать там, где i.ytimg.com
// реально отдаёт файлы (проверено: с прода и dev01 закрыт).
import { DatabaseSync } from 'node:sqlite'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), all[index + 1] ?? true])
  return pairs
}, []))

const root = process.cwd()
const dbPath = path.resolve(root, args.db ?? 'data/journal.sqlite')
const outDir = path.resolve(root, args.out ?? 'public/journal-covers')
const dryRun = Boolean(args['dry-run'])
const force = Boolean(args.force)
const concurrency = Math.max(1, Number(args.concurrency ?? 4))
const timeoutMs = Number(args.timeout ?? 12000)
const quality = 'sddefault'
const minWidth = 640

function coverIds() {
  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    const rows = db.prepare("select cover from journal_posts where cover <> ''").all()
    const ids = new Set()
    for (const row of rows) {
      const match = /^https?:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/([\w-]{11})\//.exec(row.cover ?? '')
      if (match) ids.add(match[1])
    }
    return [...ids].sort()
  } finally {
    db.close()
  }
}

function jpegSize(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null
  let offset = 2
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) { offset++; continue }
    const marker = buffer[offset + 1]
    offset += 2
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    const length = (buffer[offset] << 8) | buffer[offset + 1]
    if (length < 2) return null
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (buffer[offset + 3] << 8) | buffer[offset + 4], width: (buffer[offset + 5] << 8) | buffer[offset + 6] }
    }
    offset += length
  }
  return null
}

async function download(id) {
  for (const host of ['i.ytimg.com', 'img.youtube.com']) {
    const url = `https://${host}/vi/${id}/${quality}.jpg`
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) }).catch(error => ({ error }))
    if (response.error) continue
    if (!response.ok) continue
    const type = response.headers.get('content-type') ?? ''
    if (!type.startsWith('image/')) continue
    const bytes = Buffer.from(await response.arrayBuffer())
    if (!bytes.length) continue
    const size = jpegSize(bytes)
    if (!size || size.width < minWidth) continue
    return { bytes, size, url }
  }
  return null
}

async function validExisting(file) {
  try {
    const bytes = await readFile(file)
    const size = jpegSize(bytes)
    return bytes.length > 0 && size && size.width >= minWidth ? { bytes: bytes.length, ...size } : null
  } catch {
    return null
  }
}

async function main() {
  const ids = coverIds()
  if (!ids.length) throw new Error(`В ${dbPath} не найдено ни одной YouTube-обложки`)
  console.log(`YouTube-обложек в базе: ${ids.length}`)
  if (dryRun) {
    console.log(ids.join('\n'))
    return
  }

  await mkdir(outDir, { recursive: true })
  const index = {
    generatedAt: new Date().toISOString(),
    source: `${quality}, i.ytimg.com → img.youtube.com, прямой доступ`,
    total: ids.length,
    downloaded: 0,
    reused: 0,
    failed: 0,
    files: [],
    failures: [],
  }

  let cursor = 0
  const worker = async () => {
    while (cursor < ids.length) {
      const id = ids[cursor++]
      const file = path.join(outDir, `${id}.jpg`)
      const existing = force ? null : await validExisting(file)
      if (existing) {
        index.reused++
        index.files.push({ id, file: path.relative(root, file).replace(/\\/g, '/'), bytes: existing.bytes, width: existing.width, height: existing.height })
        continue
      }
      const result = await download(id).catch(error => ({ error }))
      if (!result || result.error || !result.bytes) {
        index.failed++
        index.failures.push({ id, error: result?.error ? String(result.error?.message ?? result.error) : 'нет ответа с валидным JPEG 640+' })
        continue
      }
      const temporary = `${file}.tmp`
      await writeFile(temporary, result.bytes)
      await rename(temporary, file)
      index.downloaded++
      index.files.push({ id, file: path.relative(root, file).replace(/\\/g, '/'), bytes: result.bytes.length, width: result.size.width, height: result.size.height, url: result.url })
      if ((index.downloaded + index.failed) % 20 === 0) console.log(`готово ${index.downloaded + index.reused}/${ids.length}, ошибок ${index.failed}`)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))

  index.files.sort((a, b) => a.id.localeCompare(b.id))
  index.failures.sort((a, b) => a.id.localeCompare(b.id))
  await writeFile(path.join(outDir, 'journal-covers-index.json'), JSON.stringify(index, null, 2) + '\n')
  console.log(JSON.stringify({ total: index.total, downloaded: index.downloaded, reused: index.reused, failed: index.failed }, null, 2))
  if (!index.downloaded && !index.reused) {
    throw new Error('Ни одна обложка не получена: с этой машины YouTube-обложки недоступны. Запустите скрипт там, где i.ytimg.com отдаёт файлы.')
  }
}

main().catch(error => {
  console.error(error?.message ?? error)
  process.exit(1)
})
