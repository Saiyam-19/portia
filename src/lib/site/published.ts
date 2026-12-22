import 'server-only'
import { fetchQuery } from 'convex/nextjs'
import { unstable_cache } from 'next/cache'
import { PHASE_PRODUCTION_BUILD } from 'next/constants'
import { api } from '../../../convex/_generated/api'
import { DEFAULT_CONTENT, resolveContent, type SiteContent } from './content'

export const SITE_TAG = 'site-content'

const read = unstable_cache(async (url: string) => fetchQuery(api.site.published, {}, { url }), ['site-content'], { tags: [SITE_TAG], revalidate: 300 })

/** The landing page's live content. */
export async function publishedContent(): Promise<SiteContent> {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL
  if (!url) return DEFAULT_CONTENT
  try {
    return resolveContent(await read(url))
  } catch (error) {
    // A build must not depend on Convex being up. Later, failing keeps the last good page in place.
    if (process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD) throw error
    console.warn('[site] building the landing page with its default content', error)
    return DEFAULT_CONTENT
  }
}
