'use client'

import { useEffect, useState } from 'react'
import { openLink, submitSignUp } from '@/app/(app)/sign-up/actions'
import { authClient } from '@/lib/auth/client'
import { cn } from '@/lib/utils'
import { EmailField } from './email-field'
import { FIELD } from './field'
import { KeepFocus, Lede, Message, Morph, Part, SubmitButton } from './motion'
import { ConfirmPasswordField, PASSWORD_MISMATCH, PasswordField } from './password-field'

const linkToken = () => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? ''

/** Opened from the sign-up email, whose link carries the token in its fragment and proves the address. */
export default function SignUpForm() {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [loading, setLoading] = useState(false)
  const [dead, setDead] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void openLink(linkToken()).catch(() => undefined).then(found => {
      if (found) setEmail(found)
      else if (found === null) setDead(true)
      else setError('Couldn’t check the link. Reload the page to try again.')
    })
  }, [])

  /** Typing answers whatever the last attempt complained about. */
  const retype = (set: (value: string) => void) => (value: string) => { set(value); setError(null) }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (dead) return window.location.assign('/login?tab=signup')
    if (password !== confirmation) return setError(PASSWORD_MISMATCH)
    setLoading(true)
    setError(null)
    try {
      const problem = await submitSignUp({ token: linkToken(), name, password })
      if (!problem) {
        // On the admin site this needs the access code, which this browser may not have entered.
        const { error } = await authClient.signIn.email({ email, password })
        return window.location.assign(error ? '/login?notice=account-ready' : '/dashboard')
      }
      if (problem.dead) setDead(true)
      else setError(problem.message)
    } catch { setError('Couldn’t connect. Please try again.') }
    setLoading(false)
  }

  return (
    <div className="auth-form w-full max-w-sm">
      <Morph as="h1" className="text-xl font-semibold tracking-tight text-ink">{dead ? 'This link no longer works' : 'Create your account'}</Morph>
      <div role="status">
        <Lede>
          {dead ? 'Links work for 24 hours, until the account is created. Get a new one, or sign in if you already have an account.' : 'Your email is confirmed. Choose your name and a password of at least 8 characters.'}
        </Lede>
      </div>
      <form onSubmit={submit} className="mt-3">
        <KeepFocus screen={dead ? 'dead' : 'form'} />
        <Part open={!dead}><EmailField value={email} onChange={setEmail} disabled={dead} readOnly /></Part>
        <Part open={!dead}>
          <label htmlFor="name" className="block text-xs font-medium text-ink-2">Name</label>
          <input
            id="name" value={name} onChange={(e) => setName(e.target.value)}
            required disabled={dead} autoComplete="name" maxLength={60}
            className={cn(FIELD, 'mt-1.5')}
          />
        </Part>
        <Part open={!dead}>
          <label htmlFor="password" className="block text-xs font-medium text-ink-2">Password</label>
          <PasswordField value={password} onChange={retype(setPassword)} isNew disabled={dead} />
        </Part>
        <Part open={!dead}>
          <ConfirmPasswordField label="Confirm password" password={password} value={confirmation} onChange={retype(setConfirmation)} disabled={dead} />
        </Part>
        <Message tone="error" text={error} />
        <div className="pt-3"><SubmitButton label={dead ? 'Continue' : 'Create account'} loading={loading} disabled={!dead && !email} /></div>
      </form>
    </div>
  )
}
