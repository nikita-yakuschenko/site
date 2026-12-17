// The suite cannot tell "the target is down" from "the target regressed": a stalled
// origin turns every navigation into a 20 s timeout. Confirm that the audited target
// answers a document and the stylesheets that document requires before the suite runs,
// so an unreachable origin fails one named step instead of dozens of scenarios.
const base = (process.env.DIAG_BASE_URL || 'https://avgst.ru').replace(/\/$/, '')
const attempts = Number(process.env.DIAG_TARGET_ATTEMPTS || 18)
const pause = Number(process.env.DIAG_TARGET_PAUSE_MS || 10_000)
const requestTimeout = Number(process.env.DIAG_TARGET_TIMEOUT_MS || 8_000)
const required = 2

const get = async url => {
  const started = Date.now()
  const response = await fetch(url, { signal: AbortSignal.timeout(requestTimeout), redirect: 'follow' })
  const body = await response.text()
  return { status: response.status, ms: Date.now() - started, body }
}

const sample = async () => {
  const document = await get(base + '/')
  if (document.status !== 200) throw new Error(`document answered ${document.status}`)
  // A document that ended mid-stream still triggers DOMContentLoaded, so check the tail.
  if (!document.body.includes('</html>')) throw new Error(`document truncated at ${document.body.length} bytes`)
  const styles = [...new Set([...document.body.matchAll(/href="([^"]+\.css)"/g)].map(match => new URL(match[1], base).href))]
  if (!styles.length) throw new Error('document declares no stylesheets to verify')
  // DOMContentLoaded waits for these; a single stalled stylesheet exhausts the 20 s navigation timeout.
  for (const href of styles) {
    const asset = await get(href)
    if (asset.status !== 200) throw new Error(`${asset.status} for ${new URL(href).pathname}`)
  }
  return { ms: document.ms, bytes: document.body.length, styles: styles.length }
}

let streak = 0
let lastError
for (let attempt = 1; attempt <= attempts; attempt += 1) {
  try {
    const result = await sample()
    streak += 1
    console.log(`attempt ${attempt}: document ${result.ms} ms, ${result.bytes} bytes, ${result.styles} stylesheets — OK (${streak}/${required})`)
    if (streak >= required) {
      console.log(`Target ${base} answers documents and their stylesheets`)
      process.exit(0)
    }
  } catch (error) {
    streak = 0
    lastError = error
    console.log(`attempt ${attempt}: ${error.message}`)
  }
  if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, pause))
}
console.error(`The audited target ${base} did not answer reliably for ${attempts} attempts: ${lastError?.message}`)
process.exit(1)
