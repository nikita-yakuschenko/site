const qualities = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault']

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (!/^[\w-]{11}$/.test(id)) return new Response(null, { status: 404 })
  for (const quality of qualities) {
    const source = await fetch(`https://i.ytimg.com/vi/${id}/${quality}.jpg`).catch(() => null)
    if (!source?.ok) continue
    return new Response(source.body, {
      headers: {
        'Content-Type': source.headers.get('content-type') ?? 'image/jpeg',
        'Cache-Control': 'public, max-age=604800, s-maxage=31536000, immutable',
      },
    })
  }
  return new Response(null, { status: 404 })
}
