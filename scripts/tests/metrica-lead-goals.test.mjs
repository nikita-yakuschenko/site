import test from 'node:test'
import assert from 'node:assert/strict'
import {
  LEAD_SUCCESS_UNIQUE_COOKIE,
  bindMetricaFormGoals,
  hasLeadSuccessCookie,
  leadSuccessCookieValue,
  trackMetricaFormSuccess,
} from '../../src/lib/metrica-form-goals.ts'
import { claimNotFoundGoal } from '../../src/lib/metrica-not-found.ts'

function sessionStorageStub() {
  const items = new Map()
  return {
    getItem: key => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
  }
}

function documentStub() {
  const jar = new Map()
  return {
    get cookie() {
      return [...jar].map(([key, value]) => `${key}=${value}`).join('; ')
    },
    set cookie(value) {
      const [pair, ...attributes] = value.split(';')
      const [key, cookieValue = ''] = pair.split('=')
      const maxAge = attributes.find(attribute => attribute.trim().toLowerCase().startsWith('max-age='))
      if (maxAge && Number(maxAge.split('=')[1]) <= 0) jar.delete(key)
      else jar.set(key, cookieValue)
    },
  }
}

test('cookie lives 90 days on the whole site and is read back', () => {
  assert.match(leadSuccessCookieValue(), /^avgst_lead_success_unique=1; Max-Age=7776000; Path=\/; SameSite=Lax$/)
  assert.equal(hasLeadSuccessCookie(''), false)
  assert.equal(hasLeadSuccessCookie('other=1; avgst_lead_success_unique=1'), true)
  assert.equal(hasLeadSuccessCookie('avgst_lead_success_unique_deleted=1'), false)
})

test('unique lead goal is sent once per browser, the plain one stays on every lead', () => {
  const calls = []
  globalThis.document = documentStub()
  bindMetricaFormGoals((event, params) => calls.push([event, params]))

  trackMetricaFormSuccess('unique-receipt-1', 'contacts-question')
  assert.deepEqual(calls.map(call => call[0]), ['lead_success', 'lead_question', 'lead_success_unique'])
  assert.equal(hasLeadSuccessCookie(globalThis.document.cookie), true)

  calls.length = 0
  trackMetricaFormSuccess('unique-receipt-2', 'contacts-question')
  assert.deepEqual(calls.map(call => call[0]), ['lead_success', 'lead_question'])

  // Новая заявка из того же браузера не возвращает цель, пока cookie живёт.
  assert.equal((globalThis.document.cookie.match(/avgst_lead_success_unique=/g) ?? []).length, 1)
  assert.ok(globalThis.document.cookie.includes(LEAD_SUCCESS_UNIQUE_COOKIE))
  delete globalThis.document
})

test('404 goal is claimed once per session and survives a broken storage', () => {
  const storage = sessionStorageStub()
  assert.equal(claimNotFoundGoal(storage), true)
  assert.equal(claimNotFoundGoal(storage), false)
  assert.equal(claimNotFoundGoal({ getItem: () => null, setItem: () => { throw new Error('blocked') } }), false)
})
