import { timingSafeEqual } from 'node:crypto'
import type { Endpoint, Payload } from 'payload'
import { readTextLimited } from '../../../src/lib/request-security'
import { bitrixAuth, parseBitrixBody, portalDomain } from '../messengers/bitrix-connector'
import { bindDealEvent, dealEvent } from './bind'
import { b24Configured, exchangeCode, saveTokens } from './client'
import { handleDealAdded } from './deal'

const message = (body: string, status = 200) => new Response(body, {
  status,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
})

function sameText(left: string, right: string) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? value as Record<string, unknown> : null
}

export type CallbackTokens = { accessToken: string, refreshToken: string, expiresAt: number }

// Callback установки присылает пару токенов в auth. У ONAPPUSERREADY авторизация
// системного пользователя может прийти в data, поэтому смотрим оба места.
export function callbackTokens(body: Record<string, unknown>): CallbackTokens | null {
  for (const source of [record(body.auth), record(record(body.data)?.auth), record(body.data)]) {
    if (!source) continue
    const accessToken = String(source.access_token || source.AUTH_ID || '')
    const refreshToken = String(source.refresh_token || source.REFRESH_ID || '')
    if (!accessToken || !refreshToken) continue
    const expiresIn = Number(source.expires_in || source.AUTH_EXPIRES || 3600)
    return { accessToken, refreshToken, expiresAt: Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000 }
  }
  return null
}

// application_token приходит в том же auth. Проверяем его только когда он задан в env:
// без переменной установка работает, с ней чужие callback'и отбрасываются.
export function appTokenMatches(body: Record<string, unknown>) {
  const expected = process.env.B24_APP_TOKEN || ''
  return !expected || sameText(bitrixAuth(body).applicationToken, expected)
}

async function saveAndBind(payload: Payload, tokens: CallbackTokens) {
  await saveTokens(payload, tokens)
  const result = await bindDealEvent(payload)
  payload.logger.info(
    { event: dealEvent, handler: result.handler, bound: result.bound },
    'Событие ONCRMDEALADD привязано к приёмнику',
  )
  return result
}

// Тело уже проверено обработчиком; здесь только работа с CRM после отправки ответа.
export async function processEvent(payload: Payload, body: Record<string, unknown>) {
  const tokens = callbackTokens(body)
  if (tokens) await saveAndBind(payload, tokens)
  if (String(body.event || '').toUpperCase() === 'ONCRMDEALADD') {
    const dealId = Number(record(record(body.data)?.FIELDS)?.ID)
    if (Number.isInteger(dealId) && dealId > 0) return handleDealAdded(payload, dealId)
  }
  return null
}

// Установка приложения через ссылку авторизации: Битрикс присылает ?code=...,
// меняем его на пару токенов. Основной путь теперь callback установки ниже.
export const b24OauthEndpoint: Endpoint = {
  path: '/b24/oauth',
  method: 'get',
  handler: async req => {
    const code = new URL(req.url || '', 'http://localhost').searchParams.get('code') || ''
    if (!code) return message('Укажите параметр code из установки приложения.', 400)
    if (!b24Configured()) return message('Не заданы B24_CLIENT_ID и B24_CLIENT_SECRET.', 500)
    try {
      await saveTokens(req.payload, await exchangeCode(code))
      void bindDealEvent(req.payload)
        .then(result => req.payload.logger.info(
          { event: dealEvent, handler: result.handler, bound: result.bound },
          'Событие ONCRMDEALADD привязано к приёмнику',
        ))
        .catch(error => {
          req.payload.logger.error({ err: error }, 'Не удалось привязать событие ONCRMDEALADD')
        })
      return message('OK')
    } catch (error) {
      // Код и токены в ответ и в лог не попадают: только текст ошибки Битрикса.
      req.payload.logger.error({ err: error }, 'Не удалось получить токен Битрикс24')
      return message(`Не удалось получить токен: ${error instanceof Error ? error.message : 'ошибка'}`, 400)
    }
  },
}

// Открытие адреса в браузере не должно выглядеть как поломка приёмника.
export const b24EventGetEndpoint: Endpoint = {
  path: '/b24/event',
  method: 'get',
  handler: async () => message('OK'),
}

// Callback установки и события приложения. Битрикс не должен ждать CRM:
// отвечаем сразу, сохранение токенов, привязку и сделку разбираем после ответа.
export const b24EventEndpoint: Endpoint = {
  path: '/b24/event',
  method: 'post',
  handler: async req => {
    let body: Record<string, unknown>
    try {
      body = parseBitrixBody(req.headers.get('content-type'), await readTextLimited(req, 64 * 1024))
    } catch {
      return message('Не удалось разобрать тело события.', 400)
    }
    if (bitrixAuth(body).domain !== portalDomain) return message('Неверный портал', 403)
    if (callbackTokens(body) && !appTokenMatches(body)) return message('Неверный токен приложения', 403)
    void processEvent(req.payload, body).catch(error => {
      req.payload.logger.error({ err: error }, 'Не удалось обработать событие Битрикс24')
    })
    return message('OK')
  },
}

// Ручная привязка, если авто-привязка после установки не сработала.
export const b24BindEndpoint: Endpoint = {
  path: '/b24/bind',
  method: 'post',
  handler: async req => {
    const expected = process.env.B24_SETUP_TOKEN || ''
    if (!expected) return message('Не найдено', 404)
    if (!sameText(req.headers.get('x-b24-setup') || '', expected)) return message('Не найдено', 404)
    try {
      const result = await bindDealEvent(req.payload)
      return Response.json(
        { bound: result.bound, handler: result.handler, events: result.events },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      )
    } catch (error) {
      req.payload.logger.error({ err: error }, 'Не удалось привязать событие ONCRMDEALADD')
      return message(`Не удалось привязать событие: ${error instanceof Error ? error.message : 'ошибка'}`, 502)
    }
  },
}
