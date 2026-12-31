'use client'

import { useState } from 'react'
import { authClient } from '@/lib/auth/client'
import { KeepFocus, Lede, Message, Morph, Part, SubmitButton } from './motion'
import { ConfirmPasswordField, PASSWORD_MISMATCH, PasswordField } from './password-field'

/** Opened from the reset email, whose link carries the token in its fragment. */
export default function ResetPasswordForm() {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [loading, setLoading] = useState(false)
  const [expired, setExpired] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const expire = () => { setExpired(true); setError(null) }

  /** Typing answers whatever the last attempt complained about. */
  const retype = (set: (value: string) => void) => (value: string) => { set(value); setError(null) }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (expired) return window.location.assign('/login?forgot')
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
    if (!token) return expire()
    if (password !== confirmation) return setError(PASSWORD_MISMATCH)
    setLoading(true)
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token })
      if (!error) return window.location.assign('/login?notice=password-changed')
      if (error.code === 'INVALID_TOKEN') expire()
      else setError(error.message ?? 'Couldn’t change the password. Please try again.')
    } catch { setError('Couldn’t connect. Please try again.') }
    setLoading(false)
  }

  return (
    <div className="auth-form w-full max-w-sm">
      <Morph as="h1" className="text-xl font-semibold tracking-tight text-ink">{expired ? 'This link no longer works' : 'Choose a new password'}</Morph>
      <div role="status">
        <Lede>
          {expired ? 'Reset links work once, within an hour. Ask for a new one to choose a password.' : 'Use at least 8 characters. You’ll be signed out everywhere, then sign in with the new password.'}
        </Lede>
      </div>
      <form onSubmit={submit} className="mt-3">
        <KeepFocus screen={expired ? 'expired' : 'form'} />
        <Part open={!expired}>
          <label htmlFor="password" className="block text-xs font-medium text-ink-2">New password</label>
          <PasswordField value={password} onChange={retype(setPassword)} isNew disabled={expired} />
        </Part>
        <Part open={!expired}>
          <ConfirmPasswordField label="Confirm new password" password={password} value={confirmation} onChange={retype(setConfirmation)} disabled={expired} />
        </Part>
        <Message tone="error" text={error} />
        <div className="pt-3"><SubmitButton label={expired ? 'Get a new link' : 'Change password'} loading={loading} /></div>
      </form>
    </div>
  )
}
