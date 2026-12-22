'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { authClient } from '@/lib/auth/client'
import { track } from '@/lib/analytics'
import { Button } from '@/components/berthwise/ui/button'
import { cn } from '@/lib/utils'
import { FIELD } from './field'
import { PASSWORD_MISMATCH, PasswordField } from './password-field'

type Mode = 'signin' | 'signup' | 'forgot'

const COPY = {
  signin: { title: 'Welcome back', lede: 'Sign in to pick up your port calls where you left them.', submit: 'Sign in' },
  signup: { title: 'Create your account', lede: 'Estimate port-call costs from published scales of rates.', submit: 'Create account' },
  forgot: { title: 'Forgot your password?', lede: 'Enter your email and we’ll send you a link to choose a new one.', submit: 'Send the link' },
} satisfies Record<Mode, { title: string; lede: string; submit: string }>
const ADMIN_COPY = { ...COPY, signin: { title: 'Admin sign in', lede: 'Use your admin account. Other Berthwise accounts don’t work here.', submit: 'Sign in' } }

const NOTICES: Record<string, string> = {
  'password-changed': 'Your password is changed. Sign in with the new one.',
  'bad-link': 'That link has expired. Sign in and we’ll email you a new one.',
}

/** Where the link in the confirmation email leads once it has been checked. */
const callbackURL = '/auth/callback'
const textButton = 'text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink'

export default function LoginForm({ basicSignup, admin = false }: { basicSignup: boolean; admin?: boolean }) {
  const searchParams = useSearchParams()
  const [mode, setMode] = useState<Mode>(searchParams.has('forgot') ? 'forgot' : basicSignup && searchParams.get('tab') === 'signup' ? 'signup' : 'signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(NOTICES[searchParams.get('notice') ?? ''] ?? null)
  /** The email just sent; the screen then asks to look for it. */
  const [sent, setSent] = useState<'confirm' | 'reset' | null>(null)
  const [resent, setResent] = useState(false)

  const switchMode = (next: Mode) => {
    setMode(next)
    setConfirmation('')
    setSent(null)
    setResent(false)
    setError(null)
    setNotice(null)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (mode === 'signup' && password !== confirmation) return setError(PASSWORD_MISMATCH)
    setLoading(true)
    setError(null)
    setNotice(null)

    try {
      if (mode === 'signin') {
        const { error } = await authClient.signIn.email({ email, password, callbackURL })
        // The password was right, and a fresh confirmation email is on its way.
        if (error?.code === 'EMAIL_NOT_VERIFIED') setSent('confirm')
        else if (error) setError(error.message ?? 'Sign in failed.')
        // Reset cached Better Auth/Convex state from the previous signed-out user.
        else { track('user_signed_in'); window.location.assign('/dashboard') }
      } else if (mode === 'signup') {
        if (!basicSignup) { setError('Account creation is not enabled for this preview.'); return }
        const { error } = await authClient.signUp.email({ email, password, name: email.split('@')[0], callbackURL })
        if (error) setError(error.message ?? 'Account creation failed.')
        else { track('user_signed_up'); setSent('confirm') }
      } else {
        const { error } = await authClient.requestPasswordReset({ email })
        if (error) setError(error.message ?? 'Couldn’t send the link.')
        else setSent('reset')
      }
    } catch { setError('Couldn’t connect. Please try again.') }
    finally { setLoading(false) }
  }

  const resend = async () => {
    setLoading(true)
    setError(null)
    try {
      const { error } = sent === 'reset' ? await authClient.requestPasswordReset({ email }) : await authClient.sendVerificationEmail({ email, callbackURL })
      if (error) setError(error.message ?? 'Couldn’t send the email.')
      else setResent(true)
    } catch { setError('Couldn’t connect. Please try again.') }
    finally { setLoading(false) }
  }

  const alert = error && <p role="alert" className="rounded-control bg-red-tint px-3 py-2 text-[13px] text-red">{error}</p>

  if (sent) return (
    <div className="w-full max-w-sm">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Check your email</h1>
      <p role="status" className="mt-1.5 text-[13px] leading-5 text-ink-3">
        {sent === 'confirm'
          ? <>We sent a link to <strong className="font-medium text-ink">{email}</strong>. Open it to confirm the address and sign in.</>
          : <>If <strong className="font-medium text-ink">{email}</strong> has an account, we sent it a link to choose a new password.</>}
        {' '}It can take a minute, and may land in spam.
      </p>
      <div className="mt-6 space-y-4">
        {alert}
        <Button variant="secondary" size="lg" loading={loading} disabled={resent} onClick={() => void resend()} className="w-full">{resent ? 'Sent again' : 'Send it again'}</Button>
        <p className="text-xs text-ink-3"><button type="button" onClick={() => switchMode('signin')} className={textButton}>Back to sign in</button></p>
      </div>
    </div>
  )

  const copy = (admin ? ADMIN_COPY : COPY)[mode]

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-xl font-semibold tracking-tight text-ink">{copy.title}</h1>
      <p className="mt-1.5 text-[13px] leading-5 text-ink-3">{copy.lede}</p>

      {!admin && mode !== 'forgot' && <div role="tablist" aria-label="Account" className="mt-6 grid grid-cols-2 gap-0.5 rounded-[9px] bg-hover-2 p-0.5">
        {(['signin', 'signup'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            disabled={id === 'signup' && !basicSignup}
            onClick={() => switchMode(id)}
            className={cn(
              'h-7 rounded-[7px] text-[12.5px] font-medium transition-[background-color,color,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-50',
              mode === id ? 'bg-surface text-ink shadow-btn' : 'text-ink-2 hover:text-ink',
            )}
          >
            {id === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>}

      {notice && <p role="status" className="mt-5 rounded-control bg-hover-2 px-3 py-2 text-[13px] text-ink">{notice}</p>}

      <form onSubmit={submit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="email" className="block text-xs font-medium text-ink-2">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            autoComplete="email"
            required
            className={cn(FIELD, 'mt-1.5')}
          />
        </div>

        {mode !== 'forgot' && <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="password" className="font-medium text-ink-2">Password</label>
            {mode === 'signin' && <button type="button" onClick={() => switchMode('forgot')} className="text-ink-3 hover:text-ink">Forgot password?</button>}
          </div>
          <PasswordField value={password} onChange={setPassword} isNew={mode === 'signup'} />
        </div>}

        {mode === 'signup' && <div>
          <label htmlFor="confirm-password" className="block text-xs font-medium text-ink-2">Confirm password</label>
          <PasswordField id="confirm-password" value={confirmation} onChange={setConfirmation} isNew />
        </div>}

        {alert}

        <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
          {loading ? 'Please wait…' : copy.submit}
        </Button>
      </form>

      {mode === 'forgot' ? (
        <p className="mt-4 text-xs text-ink-3"><button type="button" onClick={() => switchMode('signin')} className={textButton}>Back to sign in</button></p>
      ) : (
        <p className="mt-8 text-xs text-ink-3">
          By continuing, you agree to our{' '}
          <Link href="/terms" className={textButton}>Terms</Link>
          {' '}and{' '}
          <Link href="/privacy" className={textButton}>Privacy Policy</Link>.
        </p>
      )}
    </div>
  )
}
