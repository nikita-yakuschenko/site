import { readFile } from 'node:fs/promises'
import path from 'node:path'

// Внешние источники перебираем в порядке вероятности: img.youtube.com отвечает
// заметно чаще, чем i.ytimg.com. Таймаут общий на все попытки, чтобы страница
// не ждала сеть дольше 1,5 с.
const hosts = ['img.youtube.com', 'i.ytimg.com']
const qualities = ['sddefault', 'hqdefault', 'mqdefault']
const externalTimeoutMs = 1500
const imageCache = 'public, max-age=604800, s-maxage=31536000, immutable'
const negativeCache = 'public, max-age=60'
const coversDir = () => process.env.JOURNAL_COVERS_DIR || path.join(process.cwd(), 'public', 'journal-covers')

async function localCover(id: string) {
  try {
    return await readFile(path.join(coversDir(), `${id}.jpg`))
  } catch {
    return null
  }
}

async function externalCover(id: string) {
  const deadline = Date.now() + externalTimeoutMs
  for (const host of hosts) {
    for (const quality of qualities) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) return null
      const source = await fetch(`https://${host}/vi/${id}/${quality}.jpg`, {
        signal: AbortSignal.timeout(remaining),
        cache: 'no-store',
      }).catch(() => null)
      if (!source?.ok || !source.body) continue
      return source
    }
  }
  return null
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (!/^[\w-]{11}$/.test(id)) return new Response(null, { status: 404 })

  const local = await localCover(id)
  if (local?.length) {
    return new Response(local, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Content-Length': String(local.length),
        'Cache-Control': imageCache,
      },
    })
  }

  const source = await externalCover(id)
  if (source) {
    return new Response(source.body, {
      headers: {
        'Content-Type': source.headers.get('content-type') ?? 'image/jpeg',
        'Cache-Control': imageCache,
      },
    })
  }

  return new Response(null, { status: 404, headers: { 'Cache-Control': negativeCache } })
}
