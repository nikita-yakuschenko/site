process.env.CMS_SEED = '0'
process.env.PAYLOAD_DB_PUSH = 'false'
process.env.CMS_MAINTENANCE = '1'

export {}

function blocksRelease(statement: string) {
  if (/row level security/i.test(statement)) return false
  if (/"product_codes"/i.test(statement)) return false
  if (/login_attempts/i.test(statement)) return false
  if (/\b(drop|create)\s+index\b/i.test(statement)) return false
  if (/\b(drop|add)\s+constraint\b/i.test(statement)) return false
  return true
}

// drizzle-kit 0.31 отдаёт числовые DEFAULT из базы строкой ('1'), а из схемы — числом (1),
// поэтому push всегда предлагает SET DEFAULT. Такой оператор безопасен, только если текущее
// значение в базе действительно равно предложенному; иначе расхождение реальное.
const numericDefaultStatement = /^ALTER TABLE (?:"[^"]+"\.)?"([^"]+)" ALTER COLUMN "([^"]+)" SET DEFAULT (-?\d+(?:\.\d+)?);$/

const { getPayload } = await import('payload')
const { default: config } = await import('../src/payload.config')

const payload = await getPayload({ config })
const pool = (payload.db as {
  pool?: { query: (text: string, values: unknown[]) => Promise<{ rows: Array<{ column_default: string | null }> }> }
}).pool

async function matchesCurrentNumericDefault(statement: string) {
  const match = numericDefaultStatement.exec(statement.trim())
  if (!match || !pool) return false
  const [, table, column, value] = match
  const { rows } = await pool.query(
    `select column_default from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = $2`,
    [table, column],
  )
  const current = rows[0]?.column_default
  if (!current) return false
  const parsed = Number(current.replace(/::[\w ]+$/i, '').replace(/'/g, ''))
  return Number.isFinite(parsed) && parsed === Number(value)
}

try {
  const adapter = payload.db as {
    schema: Record<string, unknown>
    drizzle: unknown
    requireDrizzleKit?: () => {
      pushSchema: (
        schema: Record<string, unknown>,
        drizzle: unknown,
        schemaFilters?: string[],
        tablesFilter?: string[],
      ) => Promise<{ statementsToExecute?: string[] }>
    }
  }
  const pushSchema = adapter.requireDrizzleKit?.().pushSchema
  if (!pushSchema) throw new Error('В адаптере PostgreSQL нет проверки схемы')
  const result = await Promise.race([
    pushSchema(adapter.schema, adapter.drizzle, undefined, ['!whatsapp_dialog_aliases']),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('pushSchema timeout 90s')), 90000)),
  ])
  const statements = result.statementsToExecute ?? []
  const blocking: string[] = []
  const numericDefaults: string[] = []
  for (const statement of statements) {
    if (!blocksRelease(statement)) continue
    if (await matchesCurrentNumericDefault(statement)) {
      numericDefaults.push(statement)
      continue
    }
    blocking.push(statement)
  }
  if (blocking.length) {
    console.error('В схеме не хватает изменений из конфигурации Payload:')
    for (const statement of blocking) console.error(statement)
    process.exitCode = 1
  } else if (statements.length) {
    console.log(`Схема совпадает с конфигурацией Payload. Известных расхождений: ${statements.length}, из них числовых DEFAULT, которые drizzle-kit сравнивает как строки: ${numericDefaults.length}.`)
  } else {
    console.log('Схема совпадает с конфигурацией Payload.')
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  // destroy() Payload не закрывает pg.Pool и иногда не резолвится — не блокируем выход.
  await Promise.race([
    (async () => {
      await payload.destroy().catch(() => undefined)
      await (payload.db as { pool?: { end: () => Promise<void> } }).pool?.end().catch(() => undefined)
    })(),
    new Promise<void>(resolve => setTimeout(resolve, 5000)),
  ])
}
process.exit(process.exitCode ?? 0)
