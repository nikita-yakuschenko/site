import { isQuizStandaloneEnabled } from '../lib/quiz-standalone'

export const REGISTERED_BLOCKS = [
  'hero',
  'advantagesBar',
  'popularProjects',
  'seriesBento',
  'mortgageShowcase',
  'independentReview',
  'videoTestimonials',
  'referralProgram',
  'textSection',
  'cta',
  'productionSection',
  'contactsSection',
  'leadForm',
  'projectsCatalog',
  'faq',
  'quiz',
] as const

export type RegisteredBlock = (typeof REGISTERED_BLOCKS)[number]

export function isRegisteredBlock(type: string): type is RegisteredBlock {
  // Тип остаётся в реестре, но без флага блок не рендерится: квиз — тестовый и
  // включён только на dev01.
  if (type === 'quiz' && !isQuizStandaloneEnabled()) return false
  return (REGISTERED_BLOCKS as readonly string[]).includes(type)
}
