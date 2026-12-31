'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, usePaginatedQuery, useQuery } from 'convex/react'
import { ArrowDown, Loader2 } from 'lucide-react'
import { api } from '../../../convex/_generated/api'
import type { ChatRequest, EstimateDefinition, PublicEvent, TurnDetails } from '@/lib/chat/contracts'
import { readEvents, responseError } from '@/lib/chat/stream-client'
import { initialValues, type EstimateValues } from '@/lib/maritime/estimate'
import Message from './message'
import Composer from './composer'
import ChatWorkspace from '@/components/dashboard/chat-workspace'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import type { ArtifactRef } from '@/lib/artifacts/shared'
import { TURN } from '@/lib/prompts'
import { AttachmentChips } from '@/components/artifacts/attachments'
import { ScrollArea } from '@/components/berthwise/ui/scroll-area'
import { PromptRail, type RailItem } from './prompt-rail'
import { flatten } from './work-log'

export type FormField = { name: string; label: string; type: 'text' | 'number' | 'date' | 'select' | 'radio' | 'textarea'; placeholder?: string; options?: string[]; unit?: string; hint?: string; value?: string; required?: boolean; min?: number }
export type FormCard = { toolCallId: string; title: string; description?: string; assumptions?: string[]; fields: FormField[]; response: FormResponse | null }
export type Segment = { kind: 'text'; content: string } | { kind: 'reasoning'; content: string } | { kind: 'tool'; id: string; tool: string; status: 'running' | 'done' | 'error' } | { kind: 'card'; formCard: FormCard } | { kind: 'estimate'; estimate: EstimateDefinition }
export type TurnWork = { id: string; segments: Segment[]; details?: TurnDetails; startedAt?: number; endedAt?: number }
type ChatItem = TurnWork & { role: 'user' | 'assistant'; priorTurns?: TurnWork[]; streaming?: boolean; interrupted?: 'cancelled' | 'error'; attachments?: ArtifactRef[] }
type StoredSegment = { type: 'text'; text: string } | { type: 'reasoning'; text: string } | { type: 'tool'; id: string; name: string; status: 'running' | 'done' | 'error' } | { type: 'form'; form: Omit<FormCard, 'response'> } | { type: 'estimate'; estimate: EstimateDefinition }
type FormResponse = { toolCallId: string; title: string; values: Record<string, string>; note?: string; cancelled: boolean }
type EndStatus = Extract<PublicEvent, { type: 'end' }>['status']
/** The turn this tab is streaming. It stands in for the stored turn until the stored copy has caught up. */
type Live = { requestId: string; prompt: string; showPrompt: boolean; segments: Segment[]; ended: boolean; startedAt: number; endedAt?: number; status?: EndStatus; error?: string; attachments?: ArtifactRef[] }

const FORM_TOOL = 'ask_user_input'
const toolSegment = (id: string, name: string, status: 'running' | 'done' | 'error'): Segment => ({ kind: 'tool', id, tool: name, status })

function fromStored(segment: StoredSegment): Segment | null {
  if (segment.type === 'text' || segment.type === 'reasoning') return { kind: segment.type, content: segment.text }
  if (segment.type === 'tool') return segment.name === FORM_TOOL ? null : toolSegment(segment.id, segment.name, segment.status)
  if (segment.type === 'estimate') return { kind: 'estimate', estimate: segment.estimate }
  return { kind: 'card', formCard: { ...segment.form, response: null } }
}

function applyEvent(live: Live, event: PublicEvent): Live {
  const segments = [...live.segments]
  switch (event.type) {
    case 'text':
    case 'reasoning': {
      const last = segments.at(-1)
      if (last?.kind === event.type) segments[segments.length - 1] = { kind: event.type, content: last.content + event.delta }
      else segments.push({ kind: event.type, content: event.delta })
      return { ...live, segments }
    }
    case 'tool': {
      if (event.name === FORM_TOOL) return live
      const index = segments.findIndex(segment => segment.kind === 'tool' && segment.id === event.id)
      if (index >= 0) segments[index] = toolSegment(event.id, event.name, event.status)
      else segments.push(toolSegment(event.id, event.name, event.status))
      return { ...live, segments }
    }
    case 'form':
      return { ...live, segments: [...segments, { kind: 'card', formCard: { ...event.form, response: null } }] }
    case 'estimate':
      return { ...live, segments: [...segments, { kind: 'estimate', estimate: event.estimate }] }
    case 'end':
      return { ...live, ended: true, endedAt: Date.now(), status: event.status, error: event.error }
    default:
      return live
  }
}

const interruption = (status?: string) => status === 'cancelled' || status === 'error' ? status : undefined

/** Only form submissions continue a prompt. A new message or a dismissed form ends the chain. */
function takeSubmittedTurns(items: ChatItem[]) {
  let start = items.length
  while (start > 0) {
    const previous = items[start - 1]
    if (previous.role !== 'assistant' || !previous.segments.some(segment =>
      segment.kind === 'card' && segment.formCard.response?.cancelled === false
    )) break
    start--
  }
  return items.splice(start)
}

export default function ChatView({ conversationId, initialMessage, initialRequestId, initialAttachmentIds = [] }: { conversationId: string; initialMessage?: string; initialRequestId?: string; initialAttachmentIds?: string[] }) {
  const router = useRouter()
  const conversation = useQuery(api.conversations.get, { conversationId })
  const history = usePaginatedQuery(api.conversations.turns, conversation ? { conversationId: conversation.id } : 'skip', { initialNumItems: 20 })
  const [input, setInput] = useState('')
  const [attachments, setAttachments] = useState<ArtifactRef[]>([])
  const [streamed, setLive] = useState<Live | null>(null)
  const [localError, setLocalError] = useState('')
  const [showScrollDown, setShowScrollDown] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const followRef = useRef(true)
  const userScrollAt = useRef(-Infinity)
  const markUserScroll = () => { userScrollAt.current = performance.now() }
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const initialSent = useRef(false)
  const sending = useRef(false)
  const reconnects = useRef(0)
  const editEstimate = useMutation(api.conversations.editEstimate)
  /** Estimate inputs changed here and not saved yet, by card. They are what the card shows until then. */
  const [drafts, setDrafts] = useState<Record<string, EstimateValues>>({})
  const streamAbort = useRef<AbortController | null>(null)
  useEffect(() => () => streamAbort.current?.abort(), [])

  const turns = [...history.results].reverse()
  const ready = conversation !== undefined && history.status !== 'LoadingFirstPage'
  const streamedTurn = streamed ? turns.find(turn => turn.requestId === streamed.requestId) : undefined
  // The stored projection takes over once it has recorded the turn's end, even if the stream
  // never delivered its own end (a stalled connection would otherwise leave "Working on it…").
  const storedFinished = Boolean(streamedTurn && streamedTurn.status !== 'running')
  const live = storedFinished ? null : streamed
  const stored = live ? streamedTurn : undefined
  // Release a stream that is still open after the saved turn has finished.
  useEffect(() => { if (storedFinished && streamed && !streamed.ended) streamAbort.current?.abort() }, [storedFinished, streamed])
  const running = conversation?.state === 'running' || Boolean(live && !live.ended)

  const estimates = conversation?.estimates
  const saveDrafts = useCallback(async () => {
    if (!conversation) return
    // A card is saved with its turn, so edits made while that is still running wait for it.
    const ready = Object.entries(drafts).filter(([id]) => estimates?.some(item => item.toolCallId === id))
    await Promise.all(ready.map(async ([toolCallId, values]) => {
      await editEstimate({ conversationId: conversation.id, toolCallId, values })
      // Anything typed since then is still a draft.
      setDrafts(({ [toolCallId]: latest, ...rest }) => latest === values || !latest ? rest : { ...rest, [toolCallId]: latest })
    }))
  }, [conversation, drafts, estimates, editEstimate])
  useEffect(() => {
    if (!Object.keys(drafts).length) return
    const timer = setTimeout(() => void saveDrafts().catch(() => { /* kept as a draft, and saved with the next edit or message */ }), 600)
    return () => clearTimeout(timer)
  }, [drafts, saveDrafts])

  /** Streams a turn's events into `live` until the server closes the stream. */
  const follow = useCallback(async (response: Response, base: Omit<Live, 'requestId' | 'segments' | 'ended' | 'startedAt'>) => {
    const controller = new AbortController()
    streamAbort.current?.abort()
    streamAbort.current = controller
    let current: Live | null = null
    await readEvents(response, event => {
      if (event.type === 'start') current = { ...base, requestId: event.requestId, segments: [], ended: false, startedAt: Date.now() }
      else if (current) current = applyEvent(current, event)
      if (current) setLive(current)
    }, controller.signal)
    if (controller.signal.aborted || !current) return
    // A stream that closed without an end event dropped: clearing it lets the reconnect effect rejoin the turn.
    const last: Live = current
    setLive(last.status ? { ...last, ended: true } : null)
  }, [])

  // Rejoin a turn that is running without a stream in this tab: after a reload, or from another device.
  useEffect(() => {
    if (conversation && conversation.state !== 'running') reconnects.current = 0
    if (!conversation || conversation.state !== 'running' || live || sending.current) return
    const attempt = ++reconnects.current
    if (attempt > 5) return
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/chat/stream?conversationId=${encodeURIComponent(conversation.id)}`, { credentials: 'include', cache: 'no-store' })
        if (response.status === 200) await follow(response, { prompt: '', showPrompt: false })
      } catch { /* the stored projection still shows progress */ }
    }, attempt === 1 ? 0 : 1000 * attempt)
    return () => clearTimeout(timer)
  }, [conversation, live, follow])

  const submit = useCallback(async (request: Omit<ChatRequest, 'conversationId' | 'requestId'>, prompt: string, options: { showPrompt: boolean; requestId?: string; restore?: string; attachments?: ArtifactRef[] }) => {
    if (!conversation || sending.current) return
    sending.current = true
    reconnects.current = 0
    setLocalError(''); followRef.current = true
    const requestId = options.requestId ?? crypto.randomUUID()
    setLive({ requestId, prompt, showPrompt: options.showPrompt, segments: [], ended: false, startedAt: Date.now(), attachments: options.attachments })
    try {
      await saveDrafts()
      const response = await fetch('/api/chat', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...request, conversationId: conversation.id, requestId } satisfies ChatRequest),
      })
      if (!response.ok) {
        setLocalError(await responseError(response, 'Couldn’t send. Please try again.'))
        setLive(null)
        if (options.restore) setInput(options.restore)
        if (options.attachments) setAttachments(options.attachments)
        return
      }
      sending.current = false
      await follow(response, { prompt, showPrompt: options.showPrompt, attachments: options.attachments })
    } catch {
      setLocalError('Connection lost. The response continues in the background and appears here when saved.')
      setLive(null)
    } finally {
      sending.current = false
    }
  }, [conversation, follow, saveDrafts])

  const send = useCallback(async (text: string, requestId?: string) => {
    const message = text.trim()
    const selected = attachments
    if ((!message && !selected.length) || running) return
    setInput('')
    setAttachments([])
    await submit({ ...(message ? { message } : {}), ...(selected.length ? { attachmentIds: selected.map(file => file.id) } : {}) }, message || TURN.attachmentsOnly, { showPrompt: true, requestId, restore: text, attachments: selected })
  }, [running, submit, attachments])

  useEffect(() => {
    if (!ready || !conversation || !initialMessage || initialSent.current) return
    initialSent.current = true
    const requestId = initialRequestId && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(initialRequestId) ? initialRequestId : undefined
    // A conversation with turns has already consumed this navigation intent.
    if (!history.results.length) queueMicrotask(() => void submit({ message: initialMessage, ...(initialAttachmentIds.length ? { attachmentIds: initialAttachmentIds } : {}) }, initialMessage, { showPrompt: true, requestId, restore: initialMessage }))
    window.history.replaceState(null, '', `/dashboard/chat/${conversationId}`)
  }, [ready, conversation, history.results.length, initialMessage, initialRequestId, initialAttachmentIds, conversationId, submit])

  const answerForm = (toolCallId: string, values: Record<string, string>, note: string, cancelled: boolean) => {
    const form = conversation?.pendingForm
    if (!form || form.toolCallId !== toolCallId || running) return
    void submit({ formResponse: { toolCallId, values, cancelled, ...(note.trim() ? { note: note.trim() } : {}) } }, `${cancelled ? 'Dismissed' : 'Submitted'}: ${form.title}`, { showPrompt: false })
  }

  const stopRun = async () => {
    if (!conversation) return
    try {
      const response = await fetch('/api/chat/cancel', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conversationId: conversation.id }) })
      if (!response.ok) throw new Error('Stop failed')
      streamAbort.current?.abort()
      setLive(current => current && { ...current, ended: true, endedAt: Date.now(), status: 'cancelled' })
    } catch { setLocalError('Couldn’t stop the response. Please try again.') }
  }

  // Assemble the transcript: stored turns, with the streaming turn's live copy standing in for its stored one.
  const responses = new Map(turns.flatMap(turn => turn.formResponse ? [[turn.formResponse.toolCallId, turn.formResponse] as const] : []))
  const withResponses = (segments: Segment[]) => segments.map(segment => {
    if (segment.kind !== 'card') return segment
    const response = responses.get(segment.formCard.toolCallId)
    return response ? { kind: 'card' as const, formCard: { ...segment.formCard, response } } : segment
  })
  const items: ChatItem[] = []
  for (const turn of turns) {
    const isLive = live?.requestId === turn.requestId
    const formOnly = turn.formResponse && turn.prompt === `${turn.formResponse.cancelled ? 'Dismissed' : 'Submitted'}: ${turn.formResponse.title}`
    // Keyed by request, so a streamed turn keeps its rows when the stored copy takes over.
    if (!formOnly) items.push({ id: `prompt:${turn.requestId}`, role: 'user', segments: [{ kind: 'text', content: turn.prompt }], attachments: turn.attachments , startedAt: turn.startedAt })
    const segments = isLive && live ? live.segments : turn.segments.map(segment => fromStored(segment as StoredSegment)).filter((segment): segment is Segment => segment !== null)
    const status = isLive && live?.status ? live.status : turn.status
    const endedAt = isLive ? live?.endedAt : turn.status === 'running' ? undefined : turn.updatedAt
    const finalAnswer = status === 'completed' && segments.some(segment => segment.kind === 'text' && segment.content.trim())
    const priorTurns = finalAnswer && formOnly && !turn.formResponse?.cancelled ? takeSubmittedTurns(items) : undefined
    items.push({ id: `turn:${turn.requestId}`, role: 'assistant', segments: withResponses(segments), details: turn.details, priorTurns, streaming: isLive ? !live?.ended : turn.status === 'running', interrupted: interruption(status), startedAt: turn.startedAt, endedAt })
  }
  if (live && !stored) {
    if (live.showPrompt && live.prompt) items.push({ id: `prompt:${live.requestId}`, role: 'user', segments: [{ kind: 'text', content: live.prompt }], attachments: live.attachments , startedAt: live.startedAt })
    items.push({ id: `turn:${live.requestId}`, role: 'assistant', segments: withResponses(live.segments), streaming: !live.ended, interrupted: interruption(live.status), startedAt: live.startedAt, endedAt: live.endedAt })
  }

  const railItems: RailItem[] = items.flatMap((item, index) => {
    if (item.role !== 'user') return []
    const answer = items[index + 1]?.role === 'assistant' ? items[index + 1]!.segments.findLast(segment => segment.kind === 'text') : undefined
    return [{ id: item.id, text: flatten(item.segments[0]?.kind === 'text' ? item.segments[0].content : '') || 'User message', reply: answer?.kind === 'text' ? flatten(answer.content).slice(0, 400) : '' }]
  })

  // Follow streamed content, but keep a manually opened work summary in view.
  useEffect(() => {
    const content = contentRef.current
    if (!content) return
    const observer = new ResizeObserver(() => {
      const viewport = viewportRef.current
      if (followRef.current) bottomRef.current?.scrollIntoView({ block: 'end' })
      else if (viewport) setShowScrollDown(viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight >= 100)
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [ready])
  const scrollToBottom = () => { followRef.current = true; bottomRef.current?.scrollIntoView({ block: 'end' }); setShowScrollDown(false) }
  const lastTurn = turns.at(-1)
  const turnError = live?.ended && live.status === 'error' ? live.error : !running && lastTurn?.status === 'error' ? lastTurn.error : null
  const error = localError || turnError || (!running && lastTurn?.status === 'cancelled' ? 'Response stopped. Partial work is not a completed estimate.' : '')
  const awaitingForm = Boolean(conversation?.pendingForm) && !running
  return (
    <ChatWorkspace title={conversation?.title ?? 'Conversation'} attachments={attachments} setAttachments={setAttachments} disabled={running || !ready || !conversation}>
      {conversation === null ? <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-sm text-muted-foreground"><p>Conversation not found or unavailable to this account.</p><Button size="sm" onClick={() => router.replace('/dashboard')}>New conversation</Button></div> : !ready ? <div role="status" className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />Loading conversation…</div> : <>
        {/* Ignore scroll events caused by the transcript shrinking. */}
        <div className="relative flex min-h-0 flex-1 flex-col" onWheel={markUserScroll} onTouchMove={markUserScroll} onKeyDown={markUserScroll} onPointerDown={markUserScroll}>
        <ScrollArea className="flex-1" viewportClassName="overscroll-contain" viewportRef={viewportRef} onScroll={event => {
          const e = event.currentTarget
          if (e.scrollHeight - e.scrollTop - e.clientHeight < 100) followRef.current = true
          else if (performance.now() - userScrollAt.current < 1000) followRef.current = false
          setShowScrollDown(!followRef.current)
        }}>
          <div ref={contentRef} data-timeline-root className="mx-auto w-full max-w-[740px] space-y-3 px-5 pt-4">
            {history.status === 'CanLoadMore' && <Button variant="ghost" size="sm" onClick={() => { followRef.current = false; history.loadMore(20) }}>Load earlier messages</Button>}
            {history.status === 'LoadingMore' && <p role="status" className="text-xs text-muted-foreground">Loading earlier messages…</p>}
            {items.length === 0 && <p className="py-20 text-center text-sm text-muted-foreground">Start with a port, a vessel, or a question.</p>}
            {items.map(({ attachments, ...item }) => (
              <div key={item.id}>
                {!!attachments?.length && <div className="mb-2 flex justify-end"><AttachmentChips files={attachments} /></div>}
                <Message
                  {...item}
                  formDisabled={running}
                  onWorkToggle={() => { followRef.current = false }}
                  onFormSubmit={(id, values, note) => answerForm(id, values, note, false)}
                  estimateValues={estimate => drafts[estimate.toolCallId] ?? estimates?.find(item => item.toolCallId === estimate.toolCallId)?.values ?? initialValues(estimate)}
                  onEstimateChange={(id, values) => setDrafts(current => ({ ...current, [id]: values }))}
                  onAsk={message => { if (!running) void submit({ message }, message, { showPrompt: true }) }}
                  onFormCancel={(id, note) => answerForm(id, {}, note, true)}
                />
              </div>
            ))}
            {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
            <div ref={bottomRef} className="h-10" />
          </div>
        </ScrollArea>
        <PromptRail viewport={viewportRef} items={railItems} onNavigate={() => { followRef.current = false }} />
        </div>
        <div className="relative shrink-0 px-5 pb-4">
          {showScrollDown && <Button variant="outline" size="icon-sm" className="absolute -top-10 left-1/2 -translate-x-1/2 rounded-full bg-background" aria-label="Scroll to latest message" onClick={scrollToBottom}><ArrowDown aria-hidden="true" /></Button>}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-10 h-10 bg-gradient-to-b from-transparent to-page" /><div className="relative mx-auto w-full max-w-[700px]">
            {awaitingForm && <div role="status" className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">Complete the details above, or type a reply to skip the form.</div>}
            <Composer value={input} onChange={setInput} onSend={() => void send(input)} loading={running} onStop={() => void stopRun()} textareaRef={textareaRef} attachments={attachments} onAttachmentsChange={setAttachments} placeholder={awaitingForm ? 'Or reply in your own words…' : 'Ask a follow-up question…'} />
            <p className="mt-2 text-center text-[11px] leading-relaxed text-ink-3">Confirm estimates with the port authority before invoicing.</p>
          </div>
        </div>
      </>}
    </ChatWorkspace>
  )
}
