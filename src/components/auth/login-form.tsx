'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { requestSignUpLink, submitAccessCode } from '@/app/(app)/login/actions'
import { authClient } from '@/lib/auth/client'
import { ACCESS_CODE } from '@/lib/access-code'
import { track } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { EmailField, type EmailUse } from './email-field'
import { FIELD } from './field'
import { KeepFocus, Lede, Message, Morph, Part, SubmitButton } from './motion'
import { PasswordField } from './password-field'

type Mode = 'signin' | 'signup' | 'forgot'
/** What the admin site asks for before signing in: its access code, then, once ever, the first account. */
export type Gate = 'code' | 'setup' | 'open'
/** These follow an email just sent, and ask to look for it. `confirm` is for an account made before addresses were confirmed first. */
type Sent = 'link' | 'confirm' | 'reset'
type Screen = Mode | Exclude<Gate, 'open'> | Sent
type Field = 'code' | 'email' | 'password'

const SCREENS: Record<Screen, { title: string; lede: string; submit: string; fields: Field[] }> = {
  signin: { title: 'Welcome back', lede: 'Sign in to pick up your port calls where you left them.', submit: 'Sign in', fields: ['email', 'password'] },
  signup: { title: 'Create your account', lede: 'Enter your email and we’ll send you a link. Open it to choose your name and password.', submit: 'Email me a link', fields: ['email'] },
  forgot: { title: 'Forgot your password?', lede: 'Enter your email and we’ll send you a link to choose a new one.', submit: 'Send the link', fields: ['email'] },
  link: { title: 'Check your email', lede: 'Open the link we sent you to confirm this address and create your account. It can take a minute, and may land in spam.', submit: 'Send it again', fields: ['email'] },
  confirm: { title: 'Check your email', lede: 'Open the link we sent you to confirm this address and sign in. It can take a minute, and may land in spam.', submit: 'Send it again', fields: ['email'] },
  reset: { title: 'Check your email', lede: 'If this address has an account, we sent it a link to choose a new password. It can take a minute, and may land in spam.', submit: 'Send it again', fields: ['email'] },
  code: { title: 'Enter your access code', lede: 'This area is for Berthwise admins. You can sign in once the code is accepted.', submit: 'Continue', fields: ['code'] },
  setup: { title: 'Create the master admin', lede: 'The first account on this site can do everything, and adds the other admins. We’ll email you a link to create it.', submit: 'Email me a link', fields: ['email'] },
}
const TABS = { signin: 'Sign in', signup: 'Create account' }
const ADMIN_SIGNIN = { ...SCREENS.signin, title: 'Admin sign in', lede: 'Use your admin account. Other Berthwise accounts don’t work here.' }

/** The screens that check the address as it is typed. The rest show one already sent to. */
const EMAIL_USE: Partial<Record<Screen, EmailUse>> = { signin: 'existing', forgot: 'existing', signup: 'new', setup: 'any' }

const NOTICES: Record<string, string> = {
  'account-ready': 'Your account is ready. Sign in with it.',
  'password-changed': 'Your password is changed. Sign in with the new one.',
  'bad-link': 'That link has expired. Sign in and we’ll email you a new one.',
}

/** Where the link in the confirmation email leads once it has been checked. */
const callbackURL = '/auth/callback'
const textButton = 'text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink'

export default function LoginForm({ basicSignup, admin = false, gate = 'open' }: { basicSignup: boolean; admin?: boolean; gate?: Gate }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [mode, setMode] = useState<Mode>(searchParams.has('forgot') ? 'forgot' : basicSignup && searchParams.get('tab') === 'signup' ? 'signup' : 'signin')
  const [values, setValues] = useState<Record<Field, string>>({ code: '', email: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(NOTICES[searchParams.get('notice') ?? ''] ?? null)
  const [sent, setSent] = useState<Sent | null>(null)
  const [resent, setResent] = useState(false)

  // The button stays busy until the server's next screen is here, so its label changes only once.
  const [shownGate, setShownGate] = useState(gate)
  if (gate !== shownGate) {
    setShownGate(gate)
    setLoading(false)
  }

  const screen: Screen = sent ?? (gate !== 'open' ? gate : mode)
  const { title, lede, submit: action, fields } = admin && screen === 'signin' ? ADMIN_SIGNIN : SCREENS[screen]
  const has = (field: Field) => fields.includes(field)
  const set = (field: Field) => (value: string) => setValues(current => ({ ...current, [field]: value }))
  const { email, password } = values

  const switchMode = (next: Mode) => {
    setMode(next)
    setSent(null)
    setResent(false)
    setError(null)
    setNotice(null)
  }

  /** Returns the message to show if it failed. `leaving` means another page or screen is on its way. */
  const attempt = async (): Promise<{ error?: string; leaving?: boolean }> => {
    const signIn = () => authClient.signIn.email({ email, password, callbackURL })
    // A full page load resets cached Better Auth/Convex state from the previous signed-out user.
    const enter = () => { track('user_signed_in'); window.location.assign('/dashboard'); return { leaving: true } }
    switch (screen) {
      case 'code': {
        const error = await submitAccessCode(values.code)
        return error ? { error } : { leaving: true }
      }
      case 'setup':
      case 'signup':
      case 'link': {
        const error = await requestSignUpLink(email)
        if (error) {
          // Moves on to signing in if someone else has become the master admin by now.
          if (screen === 'setup') router.refresh()
          return { error }
        }
        if (screen === 'link') setResent(true)
        else setSent('link')
        if (screen === 'signup') track('user_signed_up')
        return {}
      }
      case 'signin': {
        const { error } = await signIn()
        if (!error) return enter()
        if (error.code === 'ACCOUNT_NOT_SET_UP') { setSent('link'); return {} }
        if (error.code !== 'EMAIL_NOT_VERIFIED') return { error: error.message ?? 'Sign in failed.' }
        // The password was right, and a fresh confirmation email is on its way.
        setSent('confirm')
        return {}
      }
      case 'confirm': {
        const { error } = await authClient.sendVerificationEmail({ email, callbackURL })
        if (error) return { error: error.message ?? 'Couldn’t send the email.' }
        setResent(true)
        return {}
      }
      case 'forgot':
      case 'reset': {
        const { error } = await authClient.requestPasswordReset({ email })
        if (error?.code === 'ACCOUNT_NOT_SET_UP') { setSent('link'); return {} }
        if (error) return { error: error.message ?? 'Couldn’t send the link.' }
        if (screen === 'forgot') setSent('reset')
        else setResent(true)
        return {}
      }
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const result = await attempt().catch(() => ({ error: 'Couldn’t connect. Please try again.', leaving: false }))
    setError(result.error ?? null)
    setNotice(null)
    if (!result.leaving) setLoading(false)
  }

  return (
    <div className="auth-form w-full max-w-sm">
      <Morph as="h1" className="text-xl font-semibold tracking-tight text-ink">{title}</Morph>
      <Lede>{lede}</Lede>

      {!admin && <Part open={screen === 'signin' || screen === 'signup'} className="pt-6">
        <div role="tablist" aria-label="Account" className="relative grid grid-cols-2 gap-0.5 rounded-[9px] bg-hover-2 p-0.5">
          <span aria-hidden className={cn('absolute inset-y-0.5 left-0.5 w-[calc(50%-3px)] rounded-[7px] bg-surface shadow-btn transition-transform', mode === 'signup' && 'translate-x-[calc(100%+2px)]')} />
          {(['signin', 'signup'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              disabled={loading || (id === 'signup' && !basicSignup)}
              onClick={() => switchMode(id)}
              className={cn(
                'relative h-7 rounded-[7px] text-[12.5px] font-medium transition-colors disabled:pointer-events-none',
                id === 'signup' && !basicSignup && 'opacity-50',
                mode === id ? 'text-ink' : 'text-ink-2 hover:text-ink',
              )}
            >
              {TABS[id]}
            </button>
          ))}
        </div>
      </Part>}

      <Message tone="notice" text={notice} />

      <form onSubmit={submit} className="mt-2">
        <KeepFocus screen={screen} />
        {admin && <Part open={has('code')}>
          <label htmlFor="code" className="block text-xs font-medium text-ink-2">Access code</label>
          <input
            id="code" type="password" value={values.code} onChange={(e) => set('code')(e.target.value)}
            required disabled={!has('code')} autoFocus={gate === 'code'} autoComplete="off" maxLength={ACCESS_CODE.max}
            className={cn(FIELD, 'mt-1.5')}
          />
        </Part>}

        <Part open={has('email')}>
          <EmailField value={email} onChange={set('email')} use={EMAIL_USE[screen]} disabled={!has('email')} readOnly={sent !== null} />
        </Part>

        <Part open={has('password')}>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="password" className="font-medium text-ink-2">Password</label>
            <button type="button" inert={screen !== 'signin'} onClick={() => switchMode('forgot')} className={cn('text-ink-3 transition-[color,opacity] hover:text-ink', screen !== 'signin' && 'opacity-0')}>Forgot password?</button>
          </div>
          <PasswordField value={password} onChange={set('password')} isNew={false} disabled={!has('password')} />
        </Part>

        <Message tone="error" text={error} />

        <div className="pt-3">
          <SubmitButton label={resent ? 'Sent again' : action} loading={loading} disabled={resent} variant={sent ? 'secondary' : 'primary'} />
        </div>
      </form>

      <Part open={screen === 'forgot' || sent !== null}>
        <p className="text-xs text-ink-3"><button type="button" onClick={() => switchMode('signin')} className={textButton}>{gate === 'setup' ? 'Use another address' : 'Back to sign in'}</button></p>
      </Part>
      <Part open={gate === 'open' && !sent && mode !== 'forgot'} className="pt-8">
        <p className="text-xs text-ink-3">
          By continuing, you agree to our{' '}
          <Link href="/terms" className={textButton}>Terms</Link>
          {' '}and{' '}
          <Link href="/privacy" className={textButton}>Privacy Policy</Link>.
        </p>
      </Part>
    </div>
  )
}
