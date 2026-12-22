'use server'

import { updateTag } from 'next/cache'
import { authHelpers } from '@/lib/auth/server'
import { SITE_TAG } from '@/lib/site/published'
import { api } from '../../../../convex/_generated/api'

/** Makes the site draft live and rebuilds the landing page. Convex checks that the caller may. */
export async function publishSite() {
  await authHelpers().fetchAuthMutation(api.site.publish, {})
  updateTag(SITE_TAG)
}
