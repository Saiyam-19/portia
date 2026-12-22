'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import { authClient } from '@/lib/auth/client'
import { track } from '@/lib/analytics'
import { Button, IconSwap } from '@/components/berthwise/ui/button'
import { cn } from '@/lib/utils'
import { FIELD } from './field'

type Tab = 'signin' | 'signup'

const ADMIN_COPY = { title: 'Admin sign in', lede: 'Use your admin account. Other Berthwise accounts don’t work here.', submit: 'Sign in' }
const COPY = {
  signin: { title: 'Welcome back', lede: 'Sign in to pick up your port calls where you left them.', submit: 'Sign in' },
  signup: { title: 'Create your account', lede: 'Estimate port-call costs from published scales of rates.', submit: 'Create account' },
} satisfies Record<Tab, { title: string; lede: string; submit: string }>

export default function LoginForm({ basicSignup, admin = false }: { basicSignup: boolean; admin?: boolean }) {
  const searchParams = useSearchParams()
  const [tab, setTab] = useState<Tab>(basicSignup && searchParams.get('tab') === 'signup' ? 'signup' : 'signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const switchTab = (next: Tab) => {
    setTab(next)
    setError(null)
  }

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      if (tab === 'signin') {
        const { error } = await authClient.signIn.email({ email, password })
        if (error) setError(error.message ?? 'Sign in failed.')
        // Reset cached Better Auth/Convex state from the previous signed-out user.
        else { track('user_signed_in'); window.location.assign('/dashboard') }
      } else {
        if (!basicSignup) { setError('Account creation is not enabled for this preview.'); return }
        const { error } = await authClient.signUp.email({ email, password, name: email.split('@')[0] })
        if (error) setError(error.message ?? 'Account creation failed.')
        else { track('user_signed_up'); window.location.assign('/dashboard') }
      }
    } catch { setError('Couldn’t connect. Please try again.') }
    finally { setLoading(false) }
  }

  const copy = admin ? ADMIN_COPY : COPY[tab]

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-xl font-semibold tracking-tight text-ink">{copy.title}</h1>
      <p className="mt-1.5 text-[13px] leading-5 text-ink-3">{copy.lede}</p>

      {!admin && <div role="tablist" aria-label="Account" className="mt-6 grid grid-cols-2 gap-0.5 rounded-[9px] bg-hover-2 p-0.5">
        {(['signin', 'signup'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            disabled={id === 'signup' && !basicSignup}
            onClick={() => switchTab(id)}
            className={cn(
              'h-7 rounded-[7px] text-[12.5px] font-medium transition-[background-color,color,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-50',
              tab === id ? 'bg-surface text-ink shadow-btn' : 'text-ink-2 hover:text-ink',
            )}
          >
            {id === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>}

      <form onSubmit={handleEmailAuth} className="mt-5 space-y-4">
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

        <div>
          <label htmlFor="password" className="block text-xs font-medium text-ink-2">Password</label>
          <div className="relative mt-1.5">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={8}
              maxLength={128}
              autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
              className={cn(FIELD, 'pr-10')}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute top-1/2 right-1 -translate-y-1/2 active:scale-100"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <IconSwap on={showPassword} a={<Eye strokeWidth={1.9} />} b={<EyeOff strokeWidth={1.9} />} />
            </Button>
          </div>
        </div>

        {error && <p role="alert" className="rounded-control bg-red-tint px-3 py-2 text-[13px] text-red">{error}</p>}

        <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
          {loading ? 'Please wait…' : copy.submit}
        </Button>
      </form>

      <p className="mt-4 text-xs text-ink-3">Password recovery by email is not available yet.</p>
      <p className="mt-8 text-xs text-ink-3">
        By continuing, you agree to our{' '}
        <Link href="/terms" className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">Terms</Link>
        {' '}and{' '}
        <Link href="/privacy" className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">Privacy Policy</Link>.
      </p>
    </div>
  )
}
