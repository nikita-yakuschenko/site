import { submitLead as sendLead } from '../lib/submit-lead'
import { trackAvitoFormSuccess } from './avito-pixel'

export type { LeadAttempt } from '../lib/submit-lead'

export async function submitLead(...args: Parameters<typeof sendLead>) {
  const receipt = await sendLead(...args)
  const leadId = receipt.id || args[1].current?.requestId
  if (leadId) trackAvitoFormSuccess(leadId)
  return receipt
}
