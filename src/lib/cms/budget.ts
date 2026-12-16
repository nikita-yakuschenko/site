import 'server-only'
import { cache } from 'react'
import { CMSUnavailableError, type CMSOperation } from '../../server/cms-request'

const DEFAULT_BUDGET_MS = 4000
const MIN_BUDGET_MS = 1000
const MAX_BUDGET_MS = 20000

type RenderBudget = { startedAt: number; deadline: number; logged: boolean }

let warnedValue: string | undefined

function budgetFromEnv(): number {
  const raw = process.env.CMS_RENDER_BUDGET_MS
  if (raw === undefined) return DEFAULT_BUDGET_MS
  const value = Number(raw)
  if (raw.trim() !== '' && Number.isInteger(value) && value >= MIN_BUDGET_MS && value <= MAX_BUDGET_MS) return value
  if (raw !== warnedValue) {
    warnedValue = raw
    console.warn(`CMS_RENDER_BUDGET_MS=${raw} is invalid, expected ${MIN_BUDGET_MS}..${MAX_BUDGET_MS}; using ${DEFAULT_BUDGET_MS}`)
  }
  return DEFAULT_BUDGET_MS
}

// React's cache is per request, so a budget starts at the first CMS read of a render
// and is shared by every read in that render, including parallel ones.
const renderBudget = cache((): RenderBudget => {
  const startedAt = performance.now()
  return { startedAt, deadline: startedAt + budgetFromEnv(), logged: false }
})

export function cmsBudgetRemaining(): number {
  return Math.max(0, renderBudget().deadline - performance.now())
}

/** Read timeout bounded by the render deadline; throws once the render budget is spent. */
export function cmsReadTimeout(operation: CMSOperation, limitMs: number): number {
  const budget = renderBudget()
  const remaining = budget.deadline - performance.now()
  // AbortSignal.timeout accepts integers only, and a read must never outlive the remaining budget.
  if (remaining > 0) return Math.max(1, Math.floor(Math.min(limitMs, remaining)))
  if (!budget.logged) {
    budget.logged = true
    console.warn(JSON.stringify({
      event: 'cms.budget', operation,
      budgetMs: Math.round(budget.deadline - budget.startedAt),
      spentMs: Math.round(performance.now() - budget.startedAt),
    }))
  }
  throw new CMSUnavailableError(operation, 'timeout')
}
