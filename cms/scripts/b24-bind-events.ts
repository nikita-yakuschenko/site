import { existsSync } from 'node:fs'
import { getPayload } from 'payload'

// Разовая привязка событий сделок к приёмникам CMS: onCrmDealAdd — заявки,
// onCrmDealUpdate — мгновенная офлайн-конверсия Метрики. Повторный запуск безопасен.
if (existsSync('.env')) process.loadEnvFile('.env')

const { default: config } = await import('../src/payload.config')
const { bindDealEvents } = await import('../src/b24/bind')

const payload = await getPayload({ config })
let exitCode = 0
try {
  console.log(JSON.stringify(await bindDealEvents(payload), null, 2))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  exitCode = 1
} finally {
  await payload.destroy()
}
process.exit(exitCode)
