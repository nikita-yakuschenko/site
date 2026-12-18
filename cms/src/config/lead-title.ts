import type { LeadInput } from '../../../src/lib/leads'

const prefix = 'Новая заявка с сайта: '
const siteSuffix = /\s*\|\s*Авангард Строй\s*$/

// Названия ипотечных программ. Дублируются из src/lib/mortgage/routes, чтобы не тащить в образ CMS цепочку consent.
const mortgageTitles: Record<string, string> = {
  family39: 'Семейная ипотека 3,9%',
  family: 'Семейная ипотека',
  it: 'IT-ипотека',
  rural: 'Сельская ипотека',
  market: 'Рыночная ипотека',
}

function text(value: unknown) {
  if (typeof value === 'number') return String(value)
  return typeof value === 'string' ? value.trim() : ''
}

// Части через обычный дефис, пустые пропускаются.
function join(...parts: unknown[]) {
  return parts.map(text).filter(Boolean).join(' - ')
}

function mortgageName(id: unknown) {
  return mortgageTitles[text(id)] || ''
}

function pageName(lead: LeadInput, project: string) {
  if (project) return project
  if (lead.sourcePath === '/') return 'Главная'
  return text(lead.meta?.pageTitle).replace(siteSuffix, '') || text(lead.sourcePath)
}

const railChannel: Record<string, string> = { max: 'MAX', telegram: 'Telegram', whatsapp: 'WhatsApp' }

// Сегмент сайта в начале названия сделки: нижегородский или московский.
function regionPrefix(lead: LeadInput) {
  const region = text(lead.meta?.region).toLowerCase()
  if (region === 'msk') return '[MSK] '
  if (region === 'nn') return '[NN] '
  return ''
}

function railDeal(lead: LeadInput, project: string) {
  const channel = text(lead.meta?.channel) || text(lead.formId).replace(/^contact-rail-/, '')
  const kind = channel === 'phone'
    ? 'Заявка из формы обратного звонка'
    : `Заявка из виджета связаться в ${railChannel[channel] || ''}`.trim()
  const page = pageName(lead, project)
  return prefix + (page ? `${kind} на странице ${page}` : kind)
}

// Название сделки: по нему менеджер сразу видит, чего хочет человек.
export function leadTitle(lead: LeadInput, formTitle = '') {
  const meta = lead.meta || {}
  const project = text(meta.projectName) || text(meta.project)
  let title = ''
  switch (lead.formId) {
    case 'project-passport':
      title = `Посетитель направил запрос на получение паспорта проекта ${project}`.trim()
      break
    case 'project-configuration':
      title = prefix + join('Расчёт стоимости', project, meta.tier)
      break
    case 'ready-home-offer':
      title = prefix + join('Готовый дом', project, meta.location)
      break
    case 'architect-consultation':
      title = prefix + join('Консультация архитектора', project)
      break
    case 'mortgage-calculator':
      title = join('Консультация по ипотеке', project, mortgageName(meta.program))
      break
    case 'mortgage-consultation':
      title = join('Консультация по ипотеке', project, mortgageName(meta.program))
      break
    case 'mortgage-hero-39':
      title = join('Ипотека 3,9% — Hero проекта', project)
      break
    case 'mortgage-catalog-banner-39':
      title = 'Ипотека 3,9% — Баннер в каталоге'
      break
    case 'factory-tour':
      title = prefix + 'Экскурсия на производство'
      break
    case 'FactoryOpenDayForm':
      title = prefix + `Регистрация на день открытых дверей ${text(meta.date)}`.trim()
      break
    case 'contacts-question':
    case 'header-question': {
      const page = pageName(lead, project)
      title = prefix + (page ? `Задать вопрос на странице ${page}` : 'Задать вопрос')
      break
    }
    case 'referral-program':
      title = prefix + 'Регистрация в реферальной программе'
      break
    case 'contact-rail-max':
    case 'contact-rail-telegram':
    case 'contact-rail-whatsapp':
    case 'contact-rail-callback':
      title = railDeal(lead, project)
      break
    default:
      title = prefix + (text(meta.formHeading) || text(formTitle) || text(lead.formId))
  }
  // Квизы приходят с адресом quiz:<slug>; название сделки собираем из самого квиза и его результата.
  if (/^quiz:/.test(text(lead.formId))) title = prefix + join('Квиз', text(meta.quizTitle), text(meta.quizResult))
  return regionPrefix(lead) + title
}
