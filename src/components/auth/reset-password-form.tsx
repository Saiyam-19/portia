'use client'

import { useState } from 'react'
import { authClient } from '@/lib/auth/client'
import { Button } from '@/components/berthwise/ui/button'
import { PASSWORD_MISMATCH, PasswordField } from './password-field'

/** Opened from the reset email, whose link carries the token in its fragment. */
export default function ResetPasswordForm() {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [loading, setLoading] = useState(false)
  const [expired, setExpired] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
    if (!token) return setExpired(true)
    if (password !== confirmation) return setError(PASSWORD_MISMATCH)
    setLoading(true)
    setError(null)
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token })
      if (!error) return window.location.assign('/login?notice=password-changed')
      if (error.code === 'INVALID_TOKEN') setExpired(true)
      else setError(error.message ?? 'Couldn’t change the password. Please try again.')
    } catch { setError('Couldn’t connect. Please try again.') }
    setLoading(false)
  }

  if (expired) return (
    <div className="w-full max-w-sm">
      <h1 className="text-xl font-semibold tracking-tight text-ink">This link no longer works</h1>
      <p role="alert" className="mt-1.5 text-[13px] leading-5 text-ink-3">Reset links work once, within an hour. Ask for a new one to choose a password.</p>
      <Button variant="primary" size="lg" onClick={() => window.location.assign('/login?forgot')} className="mt-6 w-full">Get a new link</Button>
    </div>
  )
  return (
    <div className="w-full max-w-sm">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Choose a new password</h1>
      <p className="mt-1.5 text-[13px] leading-5 text-ink-3">Use at least 8 characters. You’ll be signed out everywhere, then sign in with the new password.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="password" className="block text-xs font-medium text-ink-2">New password</label>
          <PasswordField value={password} onChange={setPassword} isNew />
        </div>
        <div>
          <label htmlFor="confirm-password" className="block text-xs font-medium text-ink-2">Confirm new password</label>
          <PasswordField id="confirm-password" value={confirmation} onChange={setConfirmation} isNew />
        </div>
        {error && <p role="alert" className="rounded-control bg-red-tint px-3 py-2 text-[13px] text-red">{error}</p>}
        <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">{loading ? 'Please wait…' : 'Change password'}</Button>
      </form>
    </div>
  )
}
