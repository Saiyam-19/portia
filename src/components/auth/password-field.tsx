'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button, IconSwap } from '@/components/berthwise/ui/button'
import { cn } from '@/lib/utils'
import { FIELD } from './field'

export const PASSWORD_MISMATCH = 'The passwords don’t match.'

export function PasswordField({ id = 'password', value, onChange, isNew, disabled }: { id?: string; value: string; onChange: (value: string) => void; isNew: boolean; disabled?: boolean }) {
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
        minLength={8}
        maxLength={128}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        className={cn(FIELD, 'pr-10')}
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
