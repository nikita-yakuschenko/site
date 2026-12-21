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
  return (REGISTERED_BLOCKS as readonly string[]).includes(type)
}
