'use server'

import { ConvexError } from 'convex/values'
import { checkAddress, enterAccessCode, hasAdminPass, onAdminSite } from '@/lib/auth/admin'
import { sendSignUpLink } from '@/lib/auth/signup'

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

/** Emails the link an account is created from. Returns the message to show, or null once it is on its way. */
export async function requestSignUpLink(email: string): Promise<string | null> {
  try {
    const admin = await onAdminSite()
    if (admin && !(await hasAdminPass())) return 'The access code has changed or expired. Reload the page to enter it again.'
    await sendSignUpLink(email, admin)
    return null
  } catch (error) {
    if (error instanceof ConvexError) return error.data.code === 'THROTTLED' ? 'Too many attempts. Wait a while, then try again.' : error.data.message
    console.error('[auth] sending a sign-up link failed', error)
    return 'Couldn’t send the link. Please try again.'
  }
}
