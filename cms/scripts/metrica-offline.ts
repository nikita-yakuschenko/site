import { existsSync } from 'node:fs'
import { getPayload } from 'payload'

if (existsSync('.env')) process.loadEnvFile('.env')

const { default: config } = await import('../src/payload.config')
const { metricaOfflineSettings, readOfflineDeals, runOfflineConversions, uploadOfflineConversions } = await import('../src/metrica/offline')

const payload = await getPayload({ config })
const settings = metricaOfflineSettings()
let exitCode = 0
try {
  const report = await runOfflineConversions({
    readDeals: () => readOfflineDeals(payload),
    sentDealIds: async () => new Set((await payload.find({ collection: 'metrica-offline-conversions', limit: 0, pagination: false, depth: 0, overrideAccess: true })).docs.map(doc => doc.dealId)),
    markSent: async row => {
      await payload.create({
        collection: 'metrica-offline-conversions',
        data: { dealId: row.dealId, counterId: row.counterId, goal: row.goal, identifier: row.value, sentAt: new Date().toISOString() },
        overrideAccess: true,
      })
    },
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
