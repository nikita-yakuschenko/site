import 'server-only'
import { isCMSUnavailable } from '../../server/cms-request'
import { reportCMSFallback } from '../cms/snapshot'

/**
 * A failed read on a live project card is a temporary error, never a 404:
 * people and search engines must not lose a page that still exists in the CMS.
 * Once no snapshot exists, the only honest answer is an error page.
 */
export async function failProjectCard(slug: string, error: unknown): Promise<never> {
  if (isCMSUnavailable(error)) await reportCMSFallback('catalog', slug, error)
  throw error
}
