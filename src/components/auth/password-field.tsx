'use client'

import { useState, type ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button, IconSwap } from '@/components/berthwise/ui/button'
import { cn } from '@/lib/utils'
import { FIELD } from './field'
import { FieldStatus } from './field-status'

export const PASSWORD_MISMATCH = 'The passwords don’t match.'

const MIN_LENGTH = 8

type PasswordFieldProps = { id?: string; value: string; onChange: (value: string) => void; isNew: boolean; disabled?: boolean } & Pick<ComponentProps<'input'>, 'onFocus' | 'onBlur' | 'aria-invalid' | 'aria-describedby'>

export function PasswordField({ id = 'password', value, onChange, isNew, disabled, ...input }: PasswordFieldProps) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative mt-1.5">
      <input
        id={id}
        type={shown ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="••••••••"
        required
        disabled={disabled}
        minLength={MIN_LENGTH}
        maxLength={128}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        className={cn(FIELD, 'pr-10')}
        {...input}
      />
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => setShown(!shown)}
        className="absolute top-1/2 right-1 -translate-y-1/2 active:scale-100"
        aria-label={shown ? 'Hide password' : 'Show password'}
      >
        <IconSwap on={shown} a={<Eye strokeWidth={1.9} />} b={<EyeOff strokeWidth={1.9} />} />
      </Button>
    </div>
  )
}

/** The new password typed again, checked against the first as it is typed. */
export function ConfirmPasswordField({ label, password, value, onChange, disabled }: { label: string; password: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [editing, setEditing] = useState(false)
  // Half a password that is right so far is only a mistake once they have moved on from it.
  const unfinished = editing && password.startsWith(value)
  const problem = !value || !password ? undefined
    : value === password ? (value.length >= MIN_LENGTH ? null : undefined)
      : unfinished ? undefined : PASSWORD_MISMATCH
  return (
    <>
      <div className="flex h-4 items-center justify-between text-xs">
        <label htmlFor="confirm-password" className="font-medium text-ink-2">{label}</label>
        <FieldStatus id="confirm-password-status" problem={problem} okLabel="The passwords match" />
      </div>
      <PasswordField
        id="confirm-password" value={value} onChange={onChange} isNew disabled={disabled}
        onFocus={() => setEditing(true)} onBlur={() => setEditing(false)}
        aria-invalid={problem ? true : undefined} aria-describedby="confirm-password-status"
      />
    </>
  )
}
