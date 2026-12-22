'use client'

import { useState } from 'react'
import { useMutation } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../../convex/_generated/api'
import { FIELD } from '@/components/auth/field'
import { Button } from '@/components/berthwise/ui/button'
import { ScrollArea } from '@/components/berthwise/ui/scroll-area'
import { ACCESS_CODE } from '@/lib/access-code'
import { cn } from '@/lib/utils'
import WorkspaceHeader from './workspace-header'

export default function AdminSettings() {
  const setAccessCode = useMutation(api.admin.setAccessCode)
  const [code, setCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true); setSaved(false); setError('')
    try {
      await setAccessCode({ code })
      setCode(''); setSaved(true)
    } catch (cause) {
      setError(cause instanceof ConvexError ? cause.data.message : 'Couldn’t save the code. Please try again.')
    } finally { setSaving(false) }
  }

  return <div className="flex h-full min-h-0 flex-col">
    <WorkspaceHeader />
    <ScrollArea className="flex-1" viewportClassName="px-5 py-5 sm:px-8">
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-lg font-semibold tracking-tight text-ink">Admin settings</h1>
        <section aria-labelledby="access-code" className="mt-6 max-w-md">
          <h2 id="access-code" className="text-[13px] font-medium text-ink">Access code</h2>
          <p className="mt-1 text-[13px] leading-5 text-ink-3">Anyone opening the admin site enters this code before they can sign in. A new code replaces the old one straight away. Admins who are already signed in stay signed in.</p>
          <form onSubmit={save} className="mt-4">
            <label htmlFor="new-code" className="block text-xs font-medium text-ink-2">New access code</label>
            <div className="mt-1.5 flex items-center gap-2">
              <input id="new-code" value={code} onChange={event => { setCode(event.target.value); setSaved(false) }} required autoComplete="off" spellCheck={false}
                minLength={ACCESS_CODE.min} maxLength={ACCESS_CODE.max} aria-describedby="code-hint" className={cn(FIELD, 'font-mono')} />
              <Button type="submit" variant="primary" loading={saving}>Save</Button>
            </div>
            <p id="code-hint" className="mt-1.5 text-xs text-ink-3">{ACCESS_CODE.min} to {ACCESS_CODE.max} characters. Note it down first: it can’t be shown again.</p>
            {saved && <p role="status" className="mt-3 text-[13px] text-ink-2">Access code changed.</p>}
            {error && <p role="alert" className="mt-3 rounded-control bg-red-tint px-3 py-2 text-[13px] text-red">{error}</p>}
          </form>
        </section>
      </div>
    </ScrollArea>
  </div>
}
