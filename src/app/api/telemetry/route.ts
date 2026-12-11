import { reportEvent, sanitizeClientEvent } from '../../../lib/monitoring'

export const dynamic = 'force-dynamic'

const windowStart = { at: 0, count: 0 }

function allowedOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    // The standalone server can normalize request.url to its listener name.
    const host = request.headers.get('host') ?? new URL(request.url).host
    return new URL(origin).host === host.toLowerCase()
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  if (!allowedOrigin(request)) return new Response(null, { status: 403 })
  const now = Date.now()
  if (now - windowStart.at > 60_000) {
    windowStart.at = now
    windowStart.count = 0
  }
  windowStart.count += 1
  if (windowStart.count > 60) return new Response(null, { status: 429 })

  const length = Number(request.headers.get('content-length') || 0)
  if (length > 12_000) return new Response(null, { status: 413 })
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return new Response(null, { status: 400 })
  }
  const event = sanitizeClientEvent('site', body)
  if (!event) return new Response(null, { status: 400 })
  console.error(JSON.stringify({
    event: 'client.error',
    app: 'site',
    type: event.type,
    message: event.message.slice(0, 300),
    url: event.url,
  }))
  await reportEvent(event)
  return new Response(null, { status: 204 })
}
