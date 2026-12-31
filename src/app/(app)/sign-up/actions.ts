'use server'

import { ConvexError } from 'convex/values'
import { completeSignUp, openSignUpLink } from '@/lib/auth/signup'

/** The address the link was sent to, null when the link no longer works, or undefined when that couldn't be checked. */
export async function openLink(token: string): Promise<string | null | undefined> {
  try {
    return await openSignUpLink(token)
  } catch (error) {
    console.error('[auth] opening a sign-up link failed', error)
    return undefined
  }
}

/** Creates the account. Returns what went wrong, or null once it exists. */
export async function submitSignUp(account: { token: string; name: string; password: string }): Promise<{ message: string; dead?: boolean } | null> {
  try {
    await completeSignUp(account)
    return null
  } catch (error) {
    if (error instanceof ConvexError) return { message: error.data.message, dead: error.data.code === 'LINK_DEAD' }
    console.error('[auth] creating an account failed', error)
    return { message: 'Couldn’t create the account. Please try again.' }
  }
}
