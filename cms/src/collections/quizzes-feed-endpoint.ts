import type { Endpoint } from 'payload'
import { authorizeSiteRequest } from './project-hero-endpoint'
import type { QuizCallToAction, QuizContactMode, QuizOption, PublicQuiz, QuizQuestion, QuizResult, QuizResultRule } from '../../../src/lib/quiz/types'

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

type QuizRow = Record<string, unknown>

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function number(value: unknown, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function tags(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map(item => item.trim()) : []
}

function cta(value: unknown): QuizCallToAction | null {
  if (!value || typeof value !== 'object') return null
  const label = text((value as QuizRow).label)
  const href = text((value as QuizRow).href)
  return label && href ? { label, href } : null
}

function result(value: unknown): QuizResult {
  const row = value && typeof value === 'object' ? value as QuizRow : {}
  return { title: text(row.title), text: text(row.text), cta: cta(row.cta) }
}

function option(value: QuizRow): QuizOption | null {
  const label = text(value.label)
  const optionValue = text(value.value) || label
  if (!label || !optionValue) return null
  return { label, value: optionValue, tags: tags(value.tags), weight: number(value.weight, 1) }
}

function question(value: QuizRow): QuizQuestion | null {
  const key = text(value.key)
  const title = text(value.title)
  if (!key || !title) return null
  const options = Array.isArray(value.options) ? value.options.flatMap(item => item && typeof item === 'object' ? [option(item as QuizRow)].filter((item): item is QuizOption => Boolean(item)) : []) : []
  if (!options.length) return null
  return { key, title, message: text(value.message), allowBack: value.allowBack !== false, options }
}

function rule(value: QuizRow): QuizResultRule | null {
  const title = text(value.title)
  if (!title) return null
  return { tags: tags(value.tags), minScore: number(value.minScore), title, text: text(value.text), cta: cta(value.cta), priority: number(value.priority) }
}

export function publicQuiz(doc: QuizRow): PublicQuiz | null {
  const slug = text(doc.slug)
  const title = text(doc.title)
  if (!slug || !title || !slugPattern.test(slug)) return null
  const intro = doc.intro && typeof doc.intro === 'object' ? doc.intro as QuizRow : {}
  const resultGroup = doc.result && typeof doc.result === 'object' ? doc.result as QuizRow : {}
  const contact = doc.contact && typeof doc.contact === 'object' ? doc.contact as QuizRow : {}
  const manager = doc.manager && typeof doc.manager === 'object' ? doc.manager as QuizRow : {}
  const final = doc.final && typeof doc.final === 'object' ? doc.final as QuizRow : {}
  const analytics = doc.analytics && typeof doc.analytics === 'object' ? doc.analytics as QuizRow : {}
  const mode = text(contact.mode)
  const questions = Array.isArray(doc.questions) ? doc.questions.flatMap(item => item && typeof item === 'object' ? [question(item as QuizRow)].filter((item): item is QuizQuestion => Boolean(item)) : []) : []
  const rules = Array.isArray(resultGroup.rules) ? resultGroup.rules.flatMap(item => item && typeof item === 'object' ? [rule(item as QuizRow)].filter((item): item is QuizResultRule => Boolean(item)) : []) : []
  return {
    slug,
    title,
    intro: { heading: text(intro.heading), text: text(intro.text) },
    questions,
    result: { rules, fallback: result(resultGroup.fallback) },
    contact: { mode: mode === 'never' || mode === 'always' ? mode : 'onResult' as QuizContactMode, heading: text(contact.heading), text: text(contact.text) },
    manager: { name: text(manager.name), role: text(manager.role), text: text(manager.text) },
    final: { title: text(final.title), text: text(final.text), cta: cta(final.cta) },
    analytics: { goal: text(analytics.goal) },
  }
}

// Сайт запрашивает опубликованный квиз по адресу; черновики и админский API остаются закрытыми.
export const quizzesFeedEndpoint: Endpoint = {
  path: '/feed', method: 'get', handler: async req => {
    const denied = authorizeSiteRequest(req)
    if (denied) return denied
    const slug = new URL(req.url || '').searchParams.get('slug') || ''
    if (!slugPattern.test(slug)) return Response.json({ error: 'Некорректный адрес' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
    const found = await req.payload.find({
      collection: 'quizzes', where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
      limit: 1, depth: 0, req, overrideAccess: true,
    })
    const quiz = found.docs[0] ? publicQuiz(found.docs[0] as unknown as QuizRow) : null
    if (!quiz) return Response.json({ error: 'Квиз не найден' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
    return Response.json({ quiz }, { headers: { 'Cache-Control': 'no-store' } })
  },
}
