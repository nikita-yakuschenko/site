// Fields that never mean a content change: system stamps, publish state and counters
export const ignoredKeys = new Set([
  'id', 'createdAt', 'updatedAt', '_status', 'unpublishedAt',
  'likeCount', 'viewCount', 'shareCount', 'likeVoters', 'shareVoters',
])

const isMedia = (value: unknown): value is { id: unknown; filename: string } =>
  value !== null && typeof value === 'object' && 'id' in value && 'filename' in value

const isEmpty = (value: unknown) => value === null || value === '' || value === undefined

// Form state describes arrays by row count, so a count matching the saved length is the same content
const countMatchesArray = (count: unknown, array: unknown) =>
  typeof count === 'number' && Array.isArray(array) && count === array.length

// Compares by value while tolerating the shapes the admin form and the API use for the same content
export function valuesEqual(a: unknown, b: unknown): boolean {
  if (countMatchesArray(a, b) || countMatchesArray(b, a)) return true
  if (isMedia(a) || isMedia(b)) return (isMedia(a) ? a.id : a) === (isMedia(b) ? b.id : b)
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => valuesEqual(item, b[index]))
  }
  if (a && typeof a === 'object' && b && typeof b === 'object') {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(key => !ignoredKeys.has(key))
    return keys.every(key => valuesEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  }
  if (isEmpty(a) || isEmpty(b)) return isEmpty(a) && isEmpty(b)
  return a === b
}

// Top-level keys whose value differs from the saved or published document
export function changedKeys(current: Record<string, unknown>, saved: Record<string, unknown>) {
  return [...new Set([...Object.keys(current), ...Object.keys(saved)])].filter(key => !ignoredKeys.has(key) && !valuesEqual(current[key], saved[key]))
}
