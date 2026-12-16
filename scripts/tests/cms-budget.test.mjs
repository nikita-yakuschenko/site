import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { CMSUnavailableError } from '../../src/server/cms-request.ts'
import { cmsBudgetRemaining, cmsReadTimeout } from '../../src/lib/cms/budget.ts'
import { resolveProjectPlans } from '../../src/lib/catalog/project-plans.ts'

const internals = React.__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

// Next gives every render its own React cache dispatcher; one here is one render.
function render(t) {
  const roots = new Map()
  internals.A = { getCacheForType: create => {
    if (!roots.has(create)) roots.set(create, create())
    return roots.get(create)
  } }
  t.after(() => { internals.A = null })
}

function env(t, values) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]))
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
}

function logs(t) {
  const records = []
  const warn = console.warn
  console.warn = value => records.push(value)
  t.after(() => { console.warn = warn })
  return records
}

function fetchCounter(t) {
  let calls = 0
  const original = globalThis.fetch
  globalThis.fetch = async () => { calls += 1; throw new Error('fetch must not run') }
  t.after(() => { globalThis.fetch = original })
  return () => calls
}

test('exhausted budget fails the next read before fetch and logs once per render', async t => {
  env(t, { CMS_RENDER_BUDGET_MS: '1000', CMS_SITE_API_KEY: 'budget-test-key', CMS_PUBLIC_URL: 'https://cms.example.test' })
  const records = logs(t)
  render(t)
  const calls = fetchCounter(t)
  cmsBudgetRemaining()
  await delay(1050)

  await assert.rejects(async () => cmsReadTimeout('plans', 2500), error => error instanceof CMSUnavailableError && error.reason === 'budget')
  assert.equal(await resolveProjectPlans('barnhouse-115'), null)
  assert.equal(calls(), 0)

  const budgetLogs = records.map(value => JSON.parse(value)).filter(event => event.event === 'cms.budget')
  assert.equal(budgetLogs.length, 1)
  assert.equal(budgetLogs[0].operation, 'plans')
  assert.equal(budgetLogs[0].budgetMs, 1000)
  assert.ok(budgetLogs[0].spentMs >= 1000)

  const requestLogs = records.map(value => JSON.parse(value)).filter(event => event.event === 'cms.request' && event.outcome === 'budget')
  assert.equal(requestLogs.length, 1)
  assert.equal(requestLogs[0].operation, 'plans')
  assert.equal(requestLogs[0].route, '/other')
})

test('read timeout is the remaining budget when it is below the per-read limit', async t => {
  env(t, { CMS_RENDER_BUDGET_MS: '1000' })
  render(t)
  cmsBudgetRemaining()
  await delay(400)
  const remaining = cmsBudgetRemaining()
  const timeout = cmsReadTimeout('plans', 2500)
  assert.ok(Number.isInteger(timeout))
  assert.ok(timeout < 2500)
  assert.ok(timeout <= remaining && timeout >= remaining - 50, `${timeout} vs ${remaining}`)
})

test('reads in one render share one deadline', async t => {
  env(t, { CMS_RENDER_BUDGET_MS: '1000' })
  render(t)
  const first = cmsReadTimeout('plans', 2500)
  await delay(300)
  const second = cmsReadTimeout('configurations', 2500)
  assert.ok(first <= 1000 && first > 900)
  assert.ok(second < first - 200, `${first} then ${second}`)
})

test('independent renders do not share a deadline', async t => {
  env(t, { CMS_RENDER_BUDGET_MS: '1000' })
  render(t)
  cmsReadTimeout('plans', 2500)
  await delay(300)
  const spent = cmsBudgetRemaining()
  render(t)
  const fresh = cmsReadTimeout('plans', 2500)
  assert.ok(fresh > spent + 200, `${fresh} vs ${spent}`)
})

test('invalid budget env warns with the name and value, then falls back to the default', async t => {
  render(t)
  for (const value of ['abc', '500', '25000', '']) {
    env(t, { CMS_RENDER_BUDGET_MS: value })
    const records = []
    const warn = console.warn
    console.warn = entry => records.push(entry)
    const remaining = cmsBudgetRemaining()
    console.warn = warn
    assert.ok(remaining > 3500 && remaining <= 4000, `${value}: ${remaining}`)
    assert.equal(records.length, 1)
    assert.ok(records[0].includes('CMS_RENDER_BUDGET_MS') && records[0].includes(value))
    render(t)
  }
})
