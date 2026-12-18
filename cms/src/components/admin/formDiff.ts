// Fields that never mean a content change
export const ignoredKeys = new Set(['id', 'createdAt', 'updatedAt', '_status'])

// Drops empty values and expands relations to IDs so form and saved data compare equally
export function normalize(value: unknown): unknown {
  if (Array.isArray(value)) { const items = value.map(normalize).filter(item => item !== undefined); return items.length ? items : undefined }
  if (value && typeof value === 'object') {
    if ('id' in value && 'filename' in value) return (value as { id: unknown }).id
    const entries = Object.entries(value).filter(([key]) => !ignoredKeys.has(key)).map(([key, item]) => [key, normalize(item)] as const).filter(([, item]) => item !== undefined)
    return entries.length ? Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b))) : undefined
  }
  // Form state keeps an empty input as '', saved data as null or a missing key; zero is a real value
  return value === null || value === '' ? undefined : value
}

// Top-level keys whose value differs from the saved or published document
export function changedKeys(current: Record<string, unknown>, saved: Record<string, unknown>) {
  return [...new Set([...Object.keys(current), ...Object.keys(saved)])].filter(key => !ignoredKeys.has(key) && JSON.stringify(normalize(current[key])) !== JSON.stringify(normalize(saved[key])))
}
