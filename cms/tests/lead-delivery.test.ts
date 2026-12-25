import test from 'node:test'
import assert from 'node:assert/strict'
import { deliverLead, deliveryIsEnabled, deliveryState, deliveryOverriddenByEnv, activeRoistatProjectId, normalizeRoistatCounters } from '../src/config/lead-adapters'
const lead = { name: 'Тест', phone: '+79990000000', siteId: 'corporate', consent: true as const, formId: 'contacts-question', projectId: 'PROJ08AB', meta: { region: 'msk' } }
test('test adapter accepts a lead without any external request', async () => {
  const result = await deliverLead({ mode: 'test' }, lead, 'test-id', async () => { throw Error('unexpected network request') })
  assert.equal(result.status, 'test')
})
test('webhook receives the validated lead and request identifier; non-success fails', async () => {
  const result = await deliverLead({ mode: 'webhook', url: 'http://localhost:1234' }, lead, 'test-id', async (_url, init) => {
    const body = JSON.parse(String(init?.body))
    assert.deepEqual(body.lead, lead)
    assert.equal(body.id, 'test-id')
    assert.equal(body.title, '[MSK] Новая заявка с сайта: Задать вопрос')
    assert.equal(body.phone, lead.phone)
    assert.equal(body.name, lead.name)
    assert.equal(new Headers(init?.headers).get('X-Request-ID'), 'test-id')
    return new Response('{}')
  })
  assert.equal(result.status, 'sent')
  await assert.rejects(deliverLead({ mode: 'webhook', url: 'http://localhost:1234' }, lead, 'test-id', async () => new Response('{}', { status: 500 })))
})
test('roistat берёт адрес из настроек, иначе из окружения', async () => {
  const saved = process.env.ROISTAT_UNIVERSAL_WEBHOOK_URL
  try {
    delete process.env.ROISTAT_UNIVERSAL_WEBHOOK_URL
    await assert.rejects(deliverLead({ mode: 'roistat', url: 'http://localhost:1234' }, lead, 'test-id', async () => new Response('{}')), /integration-secret-missing/)
    process.env.ROISTAT_UNIVERSAL_WEBHOOK_URL = 'https://cloud.roistat.com/integration/webhook?key=env'
    const fromEnv = await deliverLead({ mode: 'roistat' }, { ...lead, meta: { roistatVisit: '202864' } }, 'test-id', async (url, init) => {
      assert.equal(String(url), 'https://cloud.roistat.com/integration/webhook?key=env')
      assert.equal(JSON.parse(String(init?.body)).roistat, '202864')
      return new Response('{}')
    })
    assert.equal(fromEnv.status, 'sent')
    const fromSettings = await deliverLead({ mode: 'roistat', roistatWebhookUrl: 'https://cloud.roistat.com/integration/webhook?key=panel' }, lead, 'test-id', async (url) => {
      assert.equal(String(url), 'https://cloud.roistat.com/integration/webhook?key=panel')
      return new Response('{}')
    })
    assert.equal(fromSettings.status, 'sent')
  } finally {
    if (saved === undefined) delete process.env.ROISTAT_UNIVERSAL_WEBHOOK_URL
    else process.env.ROISTAT_UNIVERSAL_WEBHOOK_URL = saved
  }
})
test('ответ Ройстата со status error — ошибка доставки с причиной, а не sent', async () => {
  const settings = { mode: 'roistat' as const, roistatWebhookUrl: 'https://cloud.roistat.com/integration/webhook?key=x' }
  const request = async () => Response.json({ status: 'error', error: 'invalid_phone', description: 'Телефон не распознан' })
  await assert.rejects(deliverLead(settings, lead, 'req-error', request), /integration-delivery-failed: invalid_phone — Телефон не распознан/)
})

test('обычный ответ Ройстата — sent, тело не-JSON не мешает доставке', async () => {
  const settings = { mode: 'roistat' as const, roistatWebhookUrl: 'https://cloud.roistat.com/integration/webhook?key=x' }
  const ok = await deliverLead(settings, lead, 'req-ok', async () => Response.json({ status: 'ok' }))
  assert.equal(ok.status, 'sent')
  const plain = await deliverLead(settings, lead, 'req-plain', async () => new Response('OK'))
  assert.equal(plain.status, 'sent')
})

test('результат доставки пишется одной строкой с ответом Ройстата и без данных заявки', async () => {
  const lines: string[] = []
  const info = console.info, warn = console.warn
  console.info = (...args: unknown[]) => { lines.push(args.map(String).join(' ')) }
  console.warn = console.info
  try {
    await deliverLead({ mode: 'roistat', roistatWebhookUrl: 'https://cloud.roistat.com/integration/webhook?key=x' }, lead, 'req-log', async () => new Response('{"status":"ok"}'))
  } finally {
    console.info = info
    console.warn = warn
  }
  assert.equal(lines.length, 1)
  assert.match(lines[0], /request=req-log form=contacts-question http=200 json=да roistat=\{"status":"ok"\}/)
  assert.equal(lines[0].includes(lead.phone), false)
  assert.equal(lines[0].includes(lead.name), false)
})

test('disabled integration and unsupported URLs cannot report successful delivery', async () => {
  await assert.rejects(deliverLead({ mode: 'disabled' }, lead, 'test-id'))
  await assert.rejects(deliverLead({ mode: 'roistat', deliveryEnabled: false, roistatWebhookUrl: 'https://cloud.roistat.com/integration/webhook?key=x' }, lead, 'test-id'))
  await assert.rejects(deliverLead({ mode: 'webhook', url: 'file:///test' }, lead, 'test-id'))
  assert.equal(deliveryIsEnabled({ mode: 'roistat', deliveryEnabled: false }), false)
  assert.equal(deliveryIsEnabled({ mode: 'roistat' }), true)
})
test('delivery state says none whenever nothing leaves the CMS', () => {
  assert.equal(deliveryState({ mode: 'test' }), 'none')
  assert.equal(deliveryState({ mode: 'disabled' }), 'none')
  assert.equal(deliveryState({ mode: 'webhook', deliveryEnabled: false }), 'none')
  assert.equal(deliveryState({ mode: 'roistat', deliveryEnabled: true }), 'queued')
  assert.equal(deliveryState({ mode: 'webhook' }), 'queued')
})

test('окружение перекрывает значение из базы: боевой адрес и режим важнее только при заданной переменной', async () => {
  const savedMode = process.env.LEAD_DELIVERY_MODE
  const savedUrl = process.env.LEAD_DELIVERY_URL
  const base = { mode: 'roistat' as const, url: 'https://prod.example/webhook', roistatWebhookUrl: 'https://cloud.roistat.com/integration/webhook?key=prod' }
  try {
    delete process.env.LEAD_DELIVERY_MODE
    delete process.env.LEAD_DELIVERY_URL
    // Без переменных доставка идёт по адресу из базы.
    const fromSettings = await deliverLead(base, lead, 'test-id', async url => {
      assert.equal(String(url), 'https://cloud.roistat.com/integration/webhook?key=prod')
      return new Response('{}')
    })
    assert.equal(fromSettings.status, 'sent')
    // Боевой адрес в глобале, тестовый в LEAD_DELIVERY_URL: доставка идёт на тестовый.
    process.env.LEAD_DELIVERY_URL = 'https://stage.example/webhook'
    const urlFromEnv = await deliverLead({ ...base, mode: 'webhook' }, lead, 'test-id', async url => {
      assert.equal(String(url), 'https://stage.example/webhook')
      return new Response('{}')
    })
    assert.equal(urlFromEnv.status, 'sent')
    // Глобал roistat, окружение webhook: вебхук по адресу из окружения.
    process.env.LEAD_DELIVERY_MODE = 'webhook'
    const modeFromEnv = await deliverLead(base, lead, 'test-id', async url => {
      assert.equal(String(url), 'https://stage.example/webhook')
      return new Response('{}')
    })
    assert.equal(modeFromEnv.status, 'sent')
    // Отключённая окружением передача не выполняется, даже если в базе включена.
    delete process.env.LEAD_DELIVERY_URL
    process.env.LEAD_DELIVERY_MODE = 'disabled'
    assert.equal(deliveryIsEnabled(base), false)
    await assert.rejects(deliverLead(base, lead, 'test-id'), /integration-disabled/)
  } finally {
    if (savedMode === undefined) delete process.env.LEAD_DELIVERY_MODE
    else process.env.LEAD_DELIVERY_MODE = savedMode
    if (savedUrl === undefined) delete process.env.LEAD_DELIVERY_URL
    else process.env.LEAD_DELIVERY_URL = savedUrl
  }
})
test('неизвестный режим из окружения игнорируется с записью в лог', async () => {
  const savedMode = process.env.LEAD_DELIVERY_MODE
  const savedWarn = console.warn
  const warnings: string[] = []
  console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')) }
  try {
    process.env.LEAD_DELIVERY_MODE = 'staging'
    const result = await deliverLead({ mode: 'test' }, lead, 'test-id')
    assert.equal(result.status, 'test')
    assert.ok(warnings.some(message => message.includes('LEAD_DELIVERY_MODE') && message.includes('staging')))
  } finally {
    console.warn = savedWarn
    if (savedMode === undefined) delete process.env.LEAD_DELIVERY_MODE
    else process.env.LEAD_DELIVERY_MODE = savedMode
  }
})
test('админка видит, что передачу задаёт окружение, только когда переменная влияет', () => {
  const savedMode = process.env.LEAD_DELIVERY_MODE
  const savedUrl = process.env.LEAD_DELIVERY_URL
  try {
    delete process.env.LEAD_DELIVERY_MODE
    delete process.env.LEAD_DELIVERY_URL
    assert.equal(deliveryOverriddenByEnv({ mode: 'webhook', url: 'https://panel.example/webhook' }), false)
    // Режим из окружения перекрывает настройку, даже если совпадает с сохранённой.
    process.env.LEAD_DELIVERY_MODE = 'webhook'
    assert.equal(deliveryOverriddenByEnv({ mode: 'webhook', url: 'https://panel.example/webhook' }), true)
    // Адрес из окружения влияет только в режиме webhook.
    delete process.env.LEAD_DELIVERY_MODE
    process.env.LEAD_DELIVERY_URL = 'https://stage.example/webhook'
    assert.equal(deliveryOverriddenByEnv({ mode: 'roistat' }), false)
    assert.equal(deliveryOverriddenByEnv({ mode: 'webhook' }), true)
  } finally {
    if (savedMode === undefined) delete process.env.LEAD_DELIVERY_MODE
    else process.env.LEAD_DELIVERY_MODE = savedMode
    if (savedUrl === undefined) delete process.env.LEAD_DELIVERY_URL
    else process.env.LEAD_DELIVERY_URL = savedUrl
  }
})
test('active counter is the first enabled project id', () => {
  assert.deepEqual(normalizeRoistatCounters([{ projectId: 'a8d2dafd7f03641ecee21e18684113d2', connectedAt: '2026-10-18', enabled: true }]), [{ projectId: 'a8d2dafd7f03641ecee21e18684113d2', connectedAt: '2026-10-18', enabled: true }])
  assert.deepEqual(activeRoistatProjectId([{ projectId: 'deadbeefdeadbeef', connectedAt: '2026-01-01', enabled: false }, { projectId: 'cafebabecafebabe', connectedAt: '2026-02-02', enabled: true }]), { projectId: 'cafebabecafebabe', configured: true })
  assert.deepEqual(activeRoistatProjectId([{ projectId: 'deadbeefdeadbeef', connectedAt: '2026-01-01', enabled: false }]), { projectId: null, configured: true })
})
