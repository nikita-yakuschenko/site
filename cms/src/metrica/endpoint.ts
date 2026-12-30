import type { Endpoint, Payload } from 'payload'
import { readTextLimited } from '../../../src/lib/request-security'
import { equalSecret } from '../automation/crypto'
import { settings } from '../automation/store'
import { parseBitrixBody, bitrixAuth, bitrixCall, portalDomain } from '../messengers/bitrix-connector'
import {
  offlineConversionSendingEnabled,
} from '../config/metrica-offline'
import {
  conversionJournal,
  metricaOfflineSettings,
  readOfflineDeal,
  sendDealConversion,
  uploadOfflineConversions,
} from './offline'

// Общий секрет для правила автоматизации и ручных проверок. Секрет идёт только в заголовке,
// в query-строку не кладётся: адреса попадают в журналы прокси и в историю браузера.
export const offlineConversionSecretEnv = 'METRICA_OFFLINE_WEBHOOK_SECRET'
const secretHeader = 'x-metrica-secret'

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

function dealIdOf(raw: Record<string, unknown>) {
  const fields = (raw.data as { FIELDS?: { ID?: unknown } } | undefined)?.FIELDS
  return String(raw.dealId || raw['data[FIELDS][ID]'] || fields?.ID || '').trim()
}

// Событие приложения Битрикс24 приходит без наших заголовков, поэтому его подлинность
// подтверждает сам Битрикс: проверяем сохранённый токен приложения, а если он запечатан
// старым ключом и не читается — спрашиваем профиль по токену из события. Внешний вызов
// (ручная проверка) допускается только с общим секретом в заголовке.
async function authorized(payload: Payload, request: { headers: Headers }, raw: Record<string, unknown>) {
  const expected = (process.env[offlineConversionSecretEnv] || '').trim()
  if (expected && equalSecret(request.headers.get(secretHeader) || '', expected)) return true
  const auth = bitrixAuth(raw)
  if (auth.domain !== portalDomain || !auth.applicationToken) return false
  try {
    const stored = (await settings(payload)).secret('messengerApplicationToken')
    if (stored && equalSecret(auth.applicationToken, stored)) return true
  } catch {
    // Секрет в настройках запечатан другим ключом: ниже проверяем токен запросом в Битрикс.
  }
  if (!auth.accessToken) return false
  try {
    const profile = await bitrixCall<{ ID?: string }>(auth.domain, auth.accessToken, 'profile')
    return Boolean(profile?.ID)
  } catch {
    return false
  }
}

// Приёмник события «сделка изменилась»: Битрикс присылает только ID, остальное читаем сами.
export const metricaDealEndpoint: Endpoint = {
  path: '/metrica/deal',
  method: 'post',
  handler: async req => {
    let raw: Record<string, unknown>
    try {
      raw = parseBitrixBody(req.headers.get('content-type'), await readTextLimited(req, 64 * 1024))
    } catch {
      return json({ error: 'Не удалось разобрать тело запроса' }, 400)
    }
    if (!(await authorized(req.payload, req, raw))) {
      req.payload.logger.warn({ ip: req.headers.get('x-forwarded-for') || '' }, 'Офлайн-конверсия: запрос без доступа')
      return json({ error: 'Нет доступа' }, 401)
    }
    const event = String(raw.event || '').toUpperCase()
    if (event && event !== 'ONCRMDEALUPDATE') return json({ accepted: true, ignored: true })
    const dealId = dealIdOf(raw)
    if (!/^\d+$/.test(dealId)) return json({ error: 'Не указан ID сделки' }, 400)
    const journal = conversionJournal(req.payload)
    let result
    try {
      result = await sendDealConversion(dealId, {
        readDeal: id => readOfflineDeal(req.payload, id),
        isSent: journal.isSent,
        claim: journal.claim,
        finish: journal.finish,
        upload: uploadOfflineConversions,
        ...metricaOfflineSettings(),
      })
    } catch (error) {
      // Ошибку чтения сделки или журнала не выдаём за успех: Битрикс повторит событие.
      const reason = error instanceof Error ? error.message : 'ошибка обработки'
      req.payload.logger.error({ dealId, err: reason }, 'Офлайн-конверсия: обработка события не удалась')
      return json({ status: 'failed', dealId, reason: reason.slice(0, 300), sendEnabled: offlineConversionSendingEnabled() }, 502)
    }
    const sendEnabled = offlineConversionSendingEnabled()
    if (result.status === 'failed') {
      req.payload.logger.error({ dealId, counterId: result.counterId, reason: result.reason }, 'Офлайн-конверсия: Метрика не приняла выгрузку')
      return json({ ...result, sendEnabled }, 502)
    }
    req.payload.logger.info({ dealId, status: result.status, counterId: result.counterId, reason: result.reason }, 'Офлайн-конверсия по событию Битрикса')
    return json({ ...result, sendEnabled })
  },
}
