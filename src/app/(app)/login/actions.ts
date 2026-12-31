'use server'

import { ConvexError } from 'convex/values'
import { checkAddress, createMaster, enterAccessCode, hasAdminPass, onAdminSite } from '@/lib/auth/admin'

/** Returns the message to show, or null once the code is accepted (the page then re-renders with the next screen). */
export async function submitAccessCode(code: string): Promise<string | null> {
  if (!(await onAdminSite())) return 'Not available here.'
  try {
    return await enterAccessCode(code) ? null : 'That code isn’t right. Check it and try again.'
  } catch (error) {
    if (error instanceof ConvexError && error.data.code === 'THROTTLED') return 'Too many attempts. Wait a while, then try again.'
    console.error('[admin] access code check failed', error)
    return 'Couldn’t check the code. Please try again.'
  }
}

/**
 * Whether an address will do for signing in (`existing`) or up (`new`): null, or the problem to show.
 * Undefined when that couldn't be checked; the form still works without it.
 */
export async function checkEmail(email: string, use: 'existing' | 'new'): Promise<string | null | undefined> {
  try {
    const admin = await onAdminSite()
    if (admin && !(await hasAdminPass())) return undefined
    return await checkAddress(email, admin ? 'admin' : use)
  } catch (error) {
    if (!(error instanceof ConvexError && error.data.code === 'THROTTLED')) console.error('[auth] email check failed', error)
    return undefined
  }
}

/** Creates the admin site's first account. Returns the message to show, or null once it exists. */
export async function submitMaster(account: { name: string; email: string; password: string }): Promise<string | null> {
  if (!(await onAdminSite())) return 'Not available here.'
  try {
    if (!(await hasAdminPass())) return 'The access code has changed or expired. Reload the page to enter it again.'
    await createMaster(account)
    return null
  } catch (error) {
    if (error instanceof ConvexError) return error.data.message
    console.error('[admin] creating the master admin failed', error)
    return 'Couldn’t create the account. Please try again.'
  }
}
