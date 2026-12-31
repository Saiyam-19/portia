'use client'

import { useEffect, useState } from 'react'
import { Check, CircleAlert } from 'lucide-react'
import { checkEmail } from '@/app/(app)/login/actions'
import { Tooltip } from '@/components/berthwise/ui/button'
import { looksLikeEmail } from '@/lib/email'
import { cn } from '@/lib/utils'
import { FIELD } from './field'

/** What the address is for: signing in to an account, creating one, or creating the master admin, where any will do. */
export type EmailUse = 'existing' | 'new' | 'any'

/** Null when the address will do, the problem when it won't, and undefined while that isn't known. */
function useEmailProblem(value: string, use: EmailUse | undefined, editing: boolean): string | null | undefined {
  const email = value.trim().toLowerCase()
  const complete = looksLikeEmail(email)
  const [answer, setAnswer] = useState<{ email: string; use: EmailUse; problem: string | null }>()

  useEffect(() => {
    if (!complete || !use || use === 'any') return
    let stale = false
    const timer = window.setTimeout(async () => {
      const problem = await checkEmail(email, use).catch(() => undefined)
      if (!stale && problem !== undefined) setAnswer({ email, use, problem })
    }, 350)
    return () => { stale = true; window.clearTimeout(timer) }
  }, [email, complete, use])

  if (!use || !email) return undefined
  // Half an address is only a mistake once they have moved on from it.
  if (!complete) return editing ? undefined : 'Enter a full email address, like you@company.com.'
  if (use === 'any') return null
  return answer?.email === email && answer.use === use ? answer.problem : undefined
}

export function EmailField({ value, onChange, use, disabled, readOnly }: { value: string; onChange: (value: string) => void; use?: EmailUse; disabled?: boolean; readOnly?: boolean }) {
  const [editing, setEditing] = useState(false)
  const problem = useEmailProblem(value, use, editing)
  return (
    <>
      <div className="flex h-4 items-center justify-between text-xs">
        <label htmlFor="email" className="font-medium text-ink-2">Email</label>
        <span id="email-status" role="status" className="flex size-4 items-center justify-center">
          {problem === null && <Check role="img" aria-label="This email works" strokeWidth={2.4} className="size-3.5 animate-[fade-in_100ms_ease-out] text-green" />}
          {problem && (
            <Tooltip label={<span aria-hidden>{problem}</span>} align="end">
              <button type="button" aria-label={problem} className="flex size-4 animate-[fade-in_100ms_ease-out] cursor-default items-center justify-center rounded-full text-red outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" />
              </button>
            </Tooltip>
          )}
        </span>
      </div>
      <input
        id="email" type="email" value={value} onChange={(e) => onChange(e.target.value)}
        onFocus={() => setEditing(true)} onBlur={() => setEditing(false)}
        required disabled={disabled} readOnly={readOnly} placeholder="you@company.com" autoComplete="email"
        aria-invalid={problem ? true : undefined} aria-describedby="email-status"
        className={cn(FIELD, 'mt-1.5')}
      />
    </>
  )
}
