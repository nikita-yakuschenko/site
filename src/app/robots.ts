import type { MetadataRoute } from 'next'
import { searchOrigin } from '../server/search-origin'

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await searchOrigin()
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/preview/', '/cms-preview/'] },
    sitemap: `${origin}/sitemap.xml`,
  }
}
