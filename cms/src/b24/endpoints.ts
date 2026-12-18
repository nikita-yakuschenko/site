import type { Endpoint } from 'payload'
import { readTextLimited } from '../../../src/lib/request-security'
import { bitrixAuth, parseBitrixBody, portalDomain } from '../messengers/bitrix-connector'
import { b24Configured, exchangeCode, saveTokens } from './client'
import { handleDealAdded } from './deal'

const message = (body: string, status = 200) => new Response(body, {
  status,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
})

// Установка приложения: Битрикс24 присылает ?code=..., меняем его на пару токенов.
export const b24OauthEndpoint: Endpoint = {
  path: '/b24/oauth',
  method: 'get',
  handler: async req => {
    const code = new URL(req.url || '', 'http://localhost').searchParams.get('code') || ''
    if (!code) return message('Укажите параметр code из установки приложения.', 400)
    if (!b24Configured()) return message('Не заданы B24_CLIENT_ID и B24_CLIENT_SECRET.', 500)
    try {
      await saveTokens(req.payload, await exchangeCode(code))
      return message('OK')
    } catch (error) {
      // Код и токены в ответ и в лог не попадают: только текст ошибки Битрикса.
      req.payload.logger.error({ err: error }, 'Не удалось получить токен Битрикс24')
      return message(`Не удалось получить токен: ${error instanceof Error ? error.message : 'ошибка'}`, 400)
    }
  },
}

// События приложения. Битрикс не должен ждать CRM: отвечаем сразу, сделку разбираем после ответа.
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
    const fields = body.data && typeof body.data === 'object' ? (body.data as Record<string, unknown>).FIELDS : undefined
    const dealId = Number(fields && typeof fields === 'object' ? (fields as Record<string, unknown>).ID : 0)
    if (String(body.event || '').toUpperCase() === 'ONCRMDEALADD' && Number.isInteger(dealId) && dealId > 0) {
      void handleDealAdded(req.payload, dealId).catch(error => {
        req.payload.logger.error({ err: error, dealId }, 'Не удалось перевести сделку в воронку «Авито»')
      })
    }
    return message('OK')
  },
}
