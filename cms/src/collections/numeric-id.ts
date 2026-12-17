import { APIError, type CollectionBeforeOperationHook, type CollectionConfig, type Field } from 'payload'
import { fieldAffectsData } from 'payload/shared'

// id записи в Postgres — integer (до 2 147 483 647). Payload приводит id из пути
// к числу через parseFloat (payload/dist/utilities/getRequestEntity.js), поэтому
// строка из склеенных цифр («104…132») становится 1.04e+86, а Postgres отвечает
// «invalid input syntax for type integer». Проверяем id до executeAccess и
// db.findOne, чтобы такой запрос не доходил до базы.
export const NUMERIC_ID_MAX = 2_147_483_647

export function isNumericId(value: unknown): boolean {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 && value <= NUMERIC_ID_MAX
  if (typeof value !== 'string') return false
  const text = value.trim()
  return /^\d{1,10}$/.test(text) && Number(text) > 0 && Number(text) <= NUMERIC_ID_MAX
}

export function assertNumericId(value: unknown, message = 'Некорректный id записи'): void {
  if (!isNumericId(value)) throw new APIError(message, 400)
}

export const requireNumericId: CollectionBeforeOperationHook = ({ args, operation }) => {
  if (operation !== 'read' || !('id' in args)) return
  const id = (args as { id?: unknown }).id
  if (id === undefined || id === null) return
  assertNumericId(id)
}

// Своё поле id объявляется только на верхнем уровне полей коллекции; вложенные
// id (например, builtTour.video.id у projects) коллекцию не переименовывают.
function declaresCustomID(fields: Field[] = []): boolean {
  return fields.some(field => fieldAffectsData(field) && field.name === 'id')
}

// Все коллекции CMS используют числовой id по умолчанию; хук навешивается
// в одном месте на весь список. Коллекцию с собственным id не трогаем.
export function withNumericIdGuard(collection: CollectionConfig): CollectionConfig {
  if (declaresCustomID(collection.fields)) return collection
  const beforeOperation = collection.hooks?.beforeOperation ?? []
  return { ...collection, hooks: { ...collection.hooks, beforeOperation: [requireNumericId, ...beforeOperation] } }
}
