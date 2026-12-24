import { readJsonLimited } from '../../../src/lib/request-security'
import { after } from 'next/server'
import type { CollectionConfig, GlobalConfig } from 'payload'
import { authenticated, contentManager, superAdmin } from '../access/staff'
import { authorizeSiteRequest } from './project-hero-endpoint'
import { leadInputSchema } from '../../../src/lib/leads'
import { activeRoistatProjectId, deliverLead, deliveryIsEnabled, deliveryState, roistatWebhookUrlError } from '../config/lead-adapters'
import { leadTitle } from '../config/lead-title'
import { normalizeMapsApiKey, normalizeMetricaCounterId, publicMapsKey, publicMetrica } from '../config/yandex'
import { normalizeMessengerPhone, normalizeMessengerUrl, publicMessengers } from '../../../src/lib/messengers'
import { acceptLead } from '../config/lead-intake'
import { enqueue, settings as automationSettings } from '../automation/store'
import { resolveLeadClassification } from '../config/lead-classification'
import { leadClassificationEndpoint } from './lead-classification-endpoint'
import { notifySiteRevalidate } from '../config/revalidate'

export const LeadDelivery: GlobalConfig = {
  slug: 'lead-delivery', label: 'Отправка заявок', access: { read: superAdmin, update: superAdmin },
  // Глобал не удаляется, поэтому только afterChange.
  hooks: { afterChange: [() => { notifySiteRevalidate(['settings']) }] },
  fields: [
    { name: 'mode', label: 'Способ отправки', type: 'select', required: true, defaultValue: 'disabled', options: [{ value: 'disabled', label: 'Отключено' }, { value: 'test', label: 'Тестовый обработчик' }, { value: 'webhook', label: 'API / вебхук' }, { value: 'roistat', label: 'Roistat (универсальный вебхук)' }, { value: 'bitrix', label: 'Битрикс24 (сделка напрямую)' }], admin: { description: 'Куда передавать принятые заявки. Адрес, воронка и этап задаются ниже.' } },
    { name: 'deliveryEnabled', label: 'Передача включена', type: 'checkbox', defaultValue: true, admin: { hidden: true } },
    { name: 'roistatWebhookUrl', label: 'Адрес вебхука Roistat', type: 'text', admin: { hidden: true }, validate: (value: unknown) => roistatWebhookUrlError(value) || true },
    { name: 'roistatCounters', label: 'Счётчики Roistat', type: 'json', admin: { hidden: true } },
    { name: 'metricaEnabled', label: 'Метрика включена', type: 'checkbox', defaultValue: true, admin: { hidden: true } },
    { name: 'metricaCounterId', label: 'Номер счётчика Метрики', type: 'text', admin: { hidden: true }, validate: (value: unknown) => !value || Boolean(normalizeMetricaCounterId(value)) || 'Укажите номер счётчика цифрами' },
    { name: 'metricaConnectedAt', label: 'Дата подключения Метрики', type: 'text', admin: { hidden: true } },
    { name: 'mapsEnabled', label: 'Карты включены', type: 'checkbox', defaultValue: true, admin: { hidden: true } },
    { name: 'mapsApiKey', label: 'Ключ API Яндекс.Карт', type: 'text', admin: { hidden: true }, validate: (value: unknown) => !value || Boolean(normalizeMapsApiKey(value)) || 'Укажите ключ JS API Яндекс.Карт' },
    { name: 'maxEnabled', label: 'MAX включён', type: 'checkbox', defaultValue: true, admin: { hidden: true } },
    { name: 'maxUrl', label: 'Ссылка MAX', type: 'text', admin: { hidden: true }, validate: (value: unknown) => !value || Boolean(normalizeMessengerUrl(value)) || 'Укажите ссылку HTTPS без логина и пароля' },
    { name: 'telegramEnabled', label: 'Telegram включён', type: 'checkbox', defaultValue: true, admin: { hidden: true } },
    { name: 'telegramUrl', label: 'Ссылка Telegram', type: 'text', admin: { hidden: true }, validate: (value: unknown) => !value || Boolean(normalizeMessengerUrl(value)) || 'Укажите ссылку HTTPS без логина и пароля' },
    { name: 'whatsappEnabled', label: 'WhatsApp включён', type: 'checkbox', defaultValue: true, admin: { hidden: true } },
    { name: 'whatsappPhone', label: 'Номер WhatsApp', type: 'text', admin: { hidden: true }, validate: (value: unknown) => !value || Boolean(normalizeMessengerPhone(value)) || 'Укажите номер: от 10 до 15 цифр' },
    { name: 'url', label: 'Адрес API / вебхука', type: 'text', admin: { condition: data => data.mode === 'webhook' || data.mode === 'bitrix' }, validate: (value: unknown, { siblingData }: { siblingData?: { mode?: string } }) => {
      if (siblingData?.mode !== 'webhook' && siblingData?.mode !== 'bitrix') return true
      try { const url = new URL(String(value)); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? true : 'Укажите адрес HTTP или HTTPS без логина и пароля' } catch { return 'Укажите адрес HTTP или HTTPS' }
    } },
    { name: 'authorizationEnv', label: 'Переменная окружения с заголовком Authorization', type: 'text', admin: { condition: data => data.mode === 'webhook', description: 'Необязательно. Например, CRM_AUTHORIZATION. Значение с токеном задаётся в окружении CMS.' }, validate: (value: unknown) => !value || typeof value === 'string' && /^[A-Z][A-Z0-9_]*$/.test(value) ? true : 'Укажите имя переменной окружения' },
    { name: 'bitrixCategoryId', label: 'Воронка Битрикс24', type: 'text', admin: { condition: data => data.mode === 'bitrix', description: 'Номер воронки (CATEGORY_ID). Без него передача в Битрикс24 не выполняется.' }, validate: (value: unknown) => !value || /^\d+$/.test(String(value).trim()) || 'Укажите номер воронки цифрами' },
    { name: 'bitrixStageId', label: 'Первый этап воронки', type: 'text', admin: { condition: data => data.mode === 'bitrix', description: 'Необязательно. По умолчанию C<воронка>:NEW.' }, validate: (value: unknown) => !value || /^C\d+:[A-Za-z0-9_]+$/.test(String(value).trim()) || 'Укажите этап в формате C87:NEW' },
    { name: 'bitrixAssignedById', label: 'Ответственный, ID', type: 'text', admin: { condition: data => data.mode === 'bitrix', description: 'Необязательно. Числовой ID сотрудника Битрикс24.' }, validate: (value: unknown) => !value || /^\d+$/.test(String(value).trim()) || 'Укажите числовой ID сотрудника' },
  ],
  endpoints: [
    {
      path: '/counter', method: 'get', handler: async req => {
        const settings = await req.payload.findGlobal({ slug: 'lead-delivery', req, overrideAccess: true })
        return Response.json(activeRoistatProjectId(settings.roistatCounters), { headers: { 'Cache-Control': 'public, max-age=60' } })
      },
    },
    {
      path: '/metrica', method: 'get', handler: async req => {
        const settings = await req.payload.findGlobal({ slug: 'lead-delivery', req, overrideAccess: true })
        return Response.json(publicMetrica(settings), { headers: { 'Cache-Control': 'public, max-age=60' } })
      },
    },
    {
      path: '/maps-key', method: 'get', handler: async req => {
        const settings = await req.payload.findGlobal({ slug: 'lead-delivery', req, overrideAccess: true })
        return Response.json(publicMapsKey(settings), { headers: { 'Cache-Control': 'public, max-age=60' } })
      },
    },
    {
      path: '/messengers', method: 'get', handler: async req => {
        const settings = await req.payload.findGlobal({ slug: 'lead-delivery', req, overrideAccess: true })
        return Response.json(publicMessengers(settings), { headers: { 'Cache-Control': 'public, max-age=60' } })
      },
    },
  ],
}

function storedLeadTitle(doc: { title?: unknown; requestId?: unknown; payload?: unknown }) {
  if (typeof doc.title === 'string' && doc.title.trim()) return doc.title.trim()
  const payload = doc.payload && typeof doc.payload === 'object' && !Array.isArray(doc.payload) ? doc.payload as Record<string, unknown> : null
  const fromPayload = typeof payload?.title === 'string' ? payload.title.trim() : ''
  return fromPayload || (typeof doc.requestId === 'string' ? doc.requestId : '')
}

export const LeadSubmissions: CollectionConfig = {
  slug: 'lead-submissions', labels: { singular: 'Заявка', plural: 'Заявки' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'formId', 'status', 'createdAt'], components: { views: { list: { Component: './components/admin/LeadsView#LeadsListRedirect' } } } },
  access: { read: authenticated, create: () => false, update: () => false, delete: contentManager },
  hooks: {
    beforeValidate: [({ data, originalDoc }) => data ? { ...data, ...resolveLeadClassification(data, originalDoc) } : data],
    afterRead: [({ doc }) => { doc.title = storedLeadTitle(doc); Object.assign(doc, resolveLeadClassification(doc)); return doc }],
    afterChange: [async ({ doc, operation, req }) => {
      if (operation !== 'create' || !['referral-program', 'FactoryOpenDayForm'].includes(doc.formId)) return doc
      const saved = await automationSettings(req.payload)
      if (!(saved.cutover as { active?: boolean } | null)?.active) return doc
      await enqueue(req.payload, 'intake', doc.payload as Record<string, unknown>, `intake:${doc.requestId}`, undefined, req)
      return doc
    }],
  },
  fields: [
    { name: 'leadType', type: 'select', label: 'Тип заявки', defaultValue: 'work', options: [{ value: 'work', label: 'Рабочая' }, { value: 'test', label: 'Тестовая' }, { value: 'spam', label: 'Спам' }], admin: { hidden: true } },
    { name: 'typeSource', type: 'select', defaultValue: 'auto', options: ['auto', 'manual'], admin: { hidden: true } },
    { name: 'typeReason', type: 'text', admin: { hidden: true } },
    { name: 'title', type: 'text', label: 'Название сделки', admin: { hidden: true } },
    { name: 'externalId', type: 'text', label: 'ID сделки в интеграции', admin: { hidden: true } },
    { name: 'externalContactId', type: 'text', label: 'ID контакта в интеграции', admin: { hidden: true } },
    { name: 'requestId', type: 'text', label: 'Идентификатор отправки', required: true, unique: true, admin: { hidden: true } },
    { name: 'formId', type: 'text', label: 'Форма', required: true, admin: { hidden: true } },
    { name: 'status', type: 'select', label: 'Состояние', required: true, options: [{ value: 'pending', label: 'Передача' }, { value: 'test', label: 'Принято тестовым обработчиком' }, { value: 'sent', label: 'Передано интеграции' }, { value: 'failed', label: 'Ошибка передачи' }], admin: { hidden: true } },
    { name: 'deliveryError', type: 'text', label: 'Причина ошибки передачи', admin: { hidden: true } },
    { name: 'payload', type: 'json', label: 'Данные и контекст обращения', required: true, admin: { hidden: true } },
    { name: 'details', type: 'ui', admin: { components: { Field: './components/admin/LeadSubmissionView#LeadSubmissionDetails' } } },
    { name: 'preview', type: 'ui', admin: { position: 'sidebar', components: { Field: './components/admin/LeadSubmissionView#LeadSubmissionPayload' } } },
  ],
  endpoints: [leadClassificationEndpoint, { path: '/submit', method: 'post', handler: async req => {
    const denied = authorizeSiteRequest(req)
    if (denied) return denied
    let input
    try { input = leadInputSchema.safeParse(await readJsonLimited(req)) } catch { return Response.json({ error: 'Некорректные данные' }, { status: 400 }) }
    if (!input.success || !input.data.formId) return Response.json({ error: 'Некорректные данные формы' }, { status: 400 })
    const settings = await req.payload.findGlobal({ slug: 'lead-delivery', req, overrideAccess: true })
    if (!deliveryIsEnabled(settings)) return Response.json({ error: 'Отправка не настроена' }, { status: 503 })
    const form = await req.payload.find({ collection: 'forms', where: { key: { equals: input.data.formId } }, limit: 1, depth: 0, req, overrideAccess: true })
    const title = leadTitle(input.data, form.docs[0]?.title || '')
    const lead = input.data
    const submittedAt = new Date().toISOString()
    const result = await acceptLead(lead, {
      find: async requestId => (await req.payload.find({ collection: 'lead-submissions', where: { requestId: { equals: requestId } }, limit: 1, depth: 0, overrideAccess: true })).docs[0],
      save: requestId => req.payload.create({ collection: 'lead-submissions', data: { requestId, formId: lead.formId!, status: 'pending', title, payload: { ...lead, title } }, overrideAccess: true }),
      defer: work => after(async () => {
        await work()
        if (lead.formId === 'project-passport') {
          const meta = lead.meta || {}
          const slug = typeof meta.project === 'string' ? meta.project : ''
          const region = typeof meta.region === 'string' ? meta.region : ''
          const projectName = typeof meta.projectName === 'string' ? meta.projectName : slug
          const channel = typeof meta.channel === 'string' ? meta.channel : ''
          try {
            await enqueue(req.payload, 'passport-comment', {
              requestId: lead.requestId,
              phone: lead.phone,
              slug,
              region,
              projectName,
              channel,
              title,
              submittedAt,
              createdAfter: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
            }, `passport-comment:${lead.requestId}`, new Date(Date.now() + 20000).toISOString())
          } catch (error) {
            req.payload.logger.error({ failure: error instanceof Error ? error.name : 'Error', requestId: lead.requestId, msg: 'Passport comment was not queued' })
          }
          try {
            await enqueue(req.payload, 'messenger-phone-check', {
              requestId: lead.requestId,
              phone: lead.phone,
              title,
              channel,
              projectName,
              submittedAt,
              createdAfter: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
            }, `messenger-phone-check:${lead.requestId}`, new Date(Date.now() + 45000).toISOString())
          } catch (error) {
            req.payload.logger.error({ failure: error instanceof Error ? error.name : 'Error', requestId: lead.requestId, msg: 'Messenger phone check was not queued' })
          }
        }
        // Заявка с сайта не открывает диалог в открытой линии: линия только от реального входящего
        // из мессенджера или когда менеджер сам пишет клиенту.
      }),
      deliver: requestId => deliverLead(settings, lead, requestId, fetch, title),
      update: (id, data) => req.payload.update({ collection: 'lead-submissions', id, data, overrideAccess: true }),
      report: error => req.payload.logger.error({ failure: error instanceof Error ? error.name : 'Error', requestId: lead.requestId, msg: 'Lead integration delivery failed; receipt retained in CMS' }),
    })
    return Response.json({ ...result, delivery: deliveryState(settings) }, { status: 202, headers: { 'Cache-Control': 'no-store' } })
  } }],
}
