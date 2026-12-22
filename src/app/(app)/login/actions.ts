'use server'

import { ConvexError } from 'convex/values'
import { enterAccessCode, onAdminSite } from '@/lib/auth/admin'

/** Returns the message to show, or null once the code is accepted (the page then re-renders with the sign-in form). */
export async function submitAccessCode(_previous: string | null, form: FormData): Promise<string | null> {
  if (!(await onAdminSite())) return 'Not available here.'
  try {
    return await enterAccessCode(String(form.get('code') ?? '')) ? null : 'That code isn’t right. Check it and try again.'
  } catch (error) {
    if (error instanceof ConvexError && error.data.code === 'THROTTLED') return 'Too many attempts. Wait a while, then try again.'
    console.error('[admin] access code check failed', error)
    return 'Couldn’t check the code. Please try again.'
  }
}
