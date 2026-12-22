'use client'

import { useActionState } from 'react'
import { submitAccessCode } from '@/app/(app)/login/actions'
import { Button } from '@/components/berthwise/ui/button'
import { ACCESS_CODE } from '@/lib/access-code'
import { cn } from '@/lib/utils'
import { FIELD } from './field'

export default function AccessCodeForm() {
  const [error, submit, pending] = useActionState(submitAccessCode, null)
  return (
    <div className="w-full max-w-sm">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Enter your access code</h1>
      <p className="mt-1.5 text-[13px] leading-5 text-ink-3">This area is for Berthwise admins. You can sign in once the code is accepted.</p>
      <form action={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="code" className="block text-xs font-medium text-ink-2">Access code</label>
          <input
            id="code" name="code" type="password" required autoFocus autoComplete="off" maxLength={ACCESS_CODE.max}
            aria-invalid={error !== null} aria-describedby={error ? 'code-error' : undefined}
            className={cn(FIELD, 'mt-1.5')}
          />
        </div>
        {error && <p id="code-error" role="alert" className="rounded-control bg-red-tint px-3 py-2 text-[13px] text-red">{error}</p>}
        <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">{pending ? 'Checking…' : 'Continue'}</Button>
      </form>
    </div>
  )
}
