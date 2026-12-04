'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation } from 'convex/react'
import { api } from '../../../../convex/_generated/api'
import { Calculator, List, Scale, Ship } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import Composer from '@/components/chat/composer'
import WorkspaceHeader from '@/components/dashboard/workspace-header'
import { ScrollArea } from '@/components/berthwise/ui/scroll-area'
import type { ChatModel } from '@/lib/chat-model'
import type { ArtifactRef } from '@/lib/artifacts/shared'
import { takeDraft } from '@/lib/chat/draft'

const PROMPTS = [
  { label: 'Estimate a port call', detail: 'Charges for a vessel at Mumbai', text: 'Help me estimate port charges for my vessel at Mumbai.', icon: Calculator },
  { label: 'Compare two ports', detail: 'Mumbai vs Jaigarh pilotage', text: 'Compare Mumbai & Jaigarh pilotage', icon: Scale },
  { label: 'Browse coverage', detail: 'Which ports are supported?', text: 'Which ports are supported?', icon: List },
  { label: 'Look up a vessel', detail: 'Find vessel details by IMO', text: 'Look up vessel IMO ', icon: Ship },
]

export default function DashboardPage() {
  const [message, setMessage] = useState('')
  const [attachments, setAttachments] = useState<ArtifactRef[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [model, setModel] = useState<ChatModel>('model-1')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const sendingRef = useRef(false)
  const router = useRouter()
  const createConversation = useMutation(api.conversations.create)

  // A question typed on the landing page waits here, ready to send with the chosen model.
  useEffect(() => {
    const draft = takeDraft()
    if (draft) queueMicrotask(() => { setMessage(draft); textareaRef.current?.focus() })
  }, [])

  const handleSubmit = async () => {
    const text = message.trim() || (attachments.length ? 'Please review the attached files.' : '')
    if (!text || sendingRef.current) return
    sendingRef.current = true
    setLoading(true)
    setError('')
    try {
      const id = await createConversation({ modelAlias: model })
      const requestId = crypto.randomUUID()
      const fileQuery = attachments.length ? `&files=${encodeURIComponent(attachments.map(file => file.id).join(','))}` : ''
      router.push(`/dashboard/chat/${id}?q=${encodeURIComponent(text)}&model=${model}&request=${requestId}${fileQuery}`)
    } catch {
      setError('Couldn’t start the conversation. Your message is saved here — please try again.')
      setLoading(false)
      sendingRef.current = false
    }
  }

  return (
    <div className="flex h-full flex-col">
      <WorkspaceHeader title="New chat" />
      <ScrollArea className="flex-1">
        <div className="flex min-h-full flex-col items-center justify-center px-5 pt-10 pb-16">
          <div className="w-full max-w-[680px]">
          <h1 className="mb-6 text-center text-[22px] font-semibold tracking-[-0.03em] text-ink">Where are we berthing today?</h1>
          <Composer size="hero" value={message} onChange={setMessage} onSend={() => void handleSubmit()} model={model} onModelChange={setModel} loading={loading} textareaRef={textareaRef} attachments={attachments} onAttachmentsChange={setAttachments} />
          {error && <Alert variant="destructive" className="mt-3"><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PROMPTS.map(prompt => (
              <button key={prompt.label} type="button" className="group flex items-center gap-2.5 rounded-card bg-surface/60 p-2.5 text-left shadow-hairline transition-[background-color,box-shadow] hover:bg-surface hover:shadow-raised disabled:opacity-50" disabled={loading}
                onClick={() => { setMessage(prompt.text); textareaRef.current?.focus() }}>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-[8px] bg-hover-2 text-ink-2 group-hover:bg-accent-tint group-hover:text-accent-ink"><prompt.icon className="size-3.5" strokeWidth={1.9} aria-hidden="true" /></span><span><span className="block text-[12.5px] font-medium text-ink">{prompt.label}</span><span className="block text-[12px] text-ink-3">{prompt.detail}</span></span>
              </button>
            ))}
          </div>
          <p className="mt-5 text-center text-[11px] text-ink-3">Type <span className="font-mono text-ink-2">/</span> for commands · <span className="font-mono text-ink-2">@</span> to mention a port · estimates use bundled tariff schedules</p>
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}
