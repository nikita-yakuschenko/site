// Ретенция audit trail согласий: оставляет события не старше CONSENT_RETENTION_DAYS.
// Запускает владелец сервера (Dokploy) по cron; см. docs/consent-audit.md.
import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import { rename } from 'node:fs/promises'
import { finished } from 'node:stream/promises'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { join } from 'node:path'

const file = process.argv[2] || join(process.cwd(), 'data', 'cookie-consent-events.jsonl')
const days = Number(process.env.CONSENT_RETENTION_DAYS || 90)
if (!Number.isFinite(days) || days < 1) throw new Error('CONSENT_RETENTION_DAYS должен быть положительным числом')

if (!existsSync(file)) {
  console.log(`Нет файла audit trail: ${file}`)
  process.exit(0)
}

const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
const temporary = `${file}.${randomUUID()}.tmp`
const input = createReadStream(file, 'utf8')
const output = createWriteStream(temporary, 'utf8')
const lines = createInterface({ input, crlfDelay: Infinity })
let kept = 0
let dropped = 0

for await (const line of lines) {
  if (!line.trim()) continue
  let createdAt = ''
  try { createdAt = String(JSON.parse(line)?.createdAt || '') } catch { /* повреждённую строку сохраняем */ }
  const time = Date.parse(createdAt)
  if (Number.isFinite(time) && time < cutoff) {
    dropped += 1
    continue
  }
  output.write(`${line}\n`)
  kept += 1
}

output.end()
await finished(output)
await rename(temporary, file)
console.log(`Audit trail согласий: оставлено ${kept}, удалено ${dropped} старше ${days} дн.`)
