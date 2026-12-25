import { APIError } from 'payload'
import type { CollectionBeforeChangeHook, CollectionBeforeOperationHook, PayloadRequest } from 'payload'
import { activeStaff } from './staff'

type StatusData = { _status?: string }
type DraftContext = { draftWrite?: boolean }

/**
 * Payload 3.92 не передаёт признак «Сохранить черновик» в beforeChange, но
 * передаёт его в beforeOperation (args.draft). Здесь он запоминается в контексте
 * запроса, чтобы beforeChange отличил версию от записи в основную коллекцию —
 * именно основную читает сайт.
 */
export const recordDraftWrite: CollectionBeforeOperationHook = ({ args, req }) => {
  const target = (req.context as DraftContext | undefined) ?? {}
  target.draftWrite = Boolean((args as { draft?: boolean } | undefined)?.draft)
  req.context = target
}

function isDraftSave(req: PayloadRequest) {
  return (req.context as DraftContext | undefined)?.draftWrite === true
}

/**
 * Payload при сохранении без явного `_status` записывает в основную коллекцию
 * статус `draft`. Для блоков это сняло бы текст с сайта: служебные сохранения
 * (seed, миграции, скрипты структуры) статус не передают. Поэтому здесь
 * сохраняется статус основной записи, а явный `_status` не меняется.
 */
export const keepBlockStatus: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  if (!data || (data as StatusData)._status || isDraftSave(req)) return data
  if (operation === 'update') {
    (data as StatusData)._status = (originalDoc as StatusData | undefined)?._status === 'draft' ? 'draft' : 'published'
    return data
  }
  // Новый блок из скрипта — часть сайта; редактор создаёт только черновик.
  if (operation === 'create' && (await activeStaff(req))?.role !== 'editor') (data as StatusData)._status = 'published'
  return data
}

/**
 * Редактор работает только с черновиками: сохранение не должно менять
 * опубликованное содержимое сайта без решения администратора.
 *
 * `_status: 'published'` — публикация или изменение опубликованного документа.
 * Сохранение без черновика — запись в основную коллекцию: именно её читает сайт.
 * Правило живёт в хуках, поэтому REST и GraphQL проходят через него так же,
 * как админка: обойти проверку запросом нельзя. Служебные записи (seed,
 * миграции, API сайта) идут без пользователя и правило не затрагивают.
 */
export const editorDraftsOnly: CollectionBeforeChangeHook = async ({ data, req }) => {
  const user = await activeStaff(req)
  if (user?.role !== 'editor') return data
  if ((data as StatusData | undefined)?._status === 'published') {
    throw new APIError('Публикация и изменение опубликованного доступны администратору. Сохраните черновик и передайте его на проверку.', 403)
  }
  if (!isDraftSave(req)) {
    throw new APIError('Редактор сохраняет только черновики. Нажмите «Сохранить черновик», чтобы правка не попала на сайт.', 403)
  }
  return data
}
