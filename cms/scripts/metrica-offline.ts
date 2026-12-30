import { existsSync } from 'node:fs'
import { getPayload } from 'payload'

if (existsSync('.env')) process.loadEnvFile('.env')

const { default: config } = await import('../src/payload.config')
const { conversionJournal, metricaOfflineSettings, readOfflineDeals, runOfflineConversions, uploadOfflineConversions } = await import('../src/metrica/offline')

const payload = await getPayload({ config })
const journal = conversionJournal(payload)
const settings = metricaOfflineSettings()
let exitCode = 0
try {
  const report = await runOfflineConversions({
    readDeals: () => readOfflineDeals(payload),
    sentDealIds: journal.sentDealIds,
    markSent: journal.markSent,
    upload: uploadOfflineConversions,
    send: settings.send,
    token: settings.token,
  })
  console.log(JSON.stringify(report, null, 2))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  exitCode = 1
} finally {
  await payload.destroy()
}
process.exit(exitCode)
