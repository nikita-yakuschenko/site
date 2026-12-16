export type MediaFileRow = { id: number; filename?: string | null; url?: string | null }
export type MediaFileIndex = { byName: Map<string, number>; byUrl: Map<string, number> }

const sizeSuffix = /-\d+x\d+(\.[a-z0-9]+)$/i

export function fileNameFromValue(value: string | null | undefined): string | null {
  if (!value?.trim()) return null
  let url: URL
  try {
    url = new URL(value.trim(), 'http://localhost')
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const name = url.pathname.split('/').pop() || ''
  try {
    return decodeURIComponent(name) || null
  } catch {
    return name || null
  }
}

export function buildMediaFileIndex(rows: MediaFileRow[]): MediaFileIndex {
  const index: MediaFileIndex = { byName: new Map(), byUrl: new Map() }
  for (const row of rows) {
    if (row.filename && !index.byName.has(row.filename)) index.byName.set(row.filename, row.id)
    const fromUrl = fileNameFromValue(row.url)
    if (fromUrl && !index.byUrl.has(fromUrl)) index.byUrl.set(fromUrl, row.id)
  }
  return index
}

/**
 * Thumbnail URLs carry a size suffix (`-320x320`). They point at a copy, not the
 * original file, so the suffix is only stripped when the file without it exists.
 */
export function resolveMediaFileId(value: string | null | undefined, index: MediaFileIndex): number | null {
  const name = fileNameFromValue(value)
  if (!name) return null
  const direct = index.byName.get(name) ?? index.byUrl.get(name)
  if (direct) return direct
  const base = name.replace(sizeSuffix, '$1')
  if (base === name) return null
  return index.byName.get(base) ?? index.byUrl.get(base) ?? null
}
