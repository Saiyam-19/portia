'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button, Tooltip } from '@/components/berthwise/ui/button'
import { Markdown } from '@/components/berthwise/markdown'
import { tokenize } from '@/lib/berthwise/mentions'
import EstimateCard from './estimate-card'
import FormCard from './form-card'
import { Sources, VesselCard } from './response-details'
import { formatDuration, LiveWork, ThinkingRow, TurnFold, WorkGroup, WorkingHeader, type WorkEntry } from './work-log'
import type { EstimateDefinition } from '@/lib/chat/contracts'
import type { EstimateValues } from '@/lib/maritime/estimate'
import type { Segment, TurnWork } from './chat-view'

interface Props extends TurnWork {
  role: 'user' | 'assistant'
  priorTurns?: TurnWork[]
  streaming?: boolean
  /** How a finished turn ended short of an answer. */
  interrupted?: 'cancelled' | 'error'
  onWorkToggle: () => void
  formDisabled?: boolean
  onFormSubmit?: (toolCallId: string, data: Record<string, string>, note: string) => void
  onFormCancel?: (toolCallId: string, note: string) => void
  estimateValues: (estimate: EstimateDefinition) => EstimateValues
  onEstimateChange: (toolCallId: string, values: EstimateValues) => void
  onAsk: (message: string) => void
}

type Block =
  | { kind: 'work'; entries: WorkEntry[] }
  | Extract<Segment, { kind: 'text' | 'card' | 'estimate' }>

/** Consecutive thoughts and tool calls become one run of work between pieces of the answer. */
function toBlocks(segments: Segment[]): Block[] {
  const blocks: Block[] = []
  for (const segment of segments) {
    if (segment.kind === 'reasoning' || segment.kind === 'tool') {
      const last = blocks.at(-1)
      if (last?.kind === 'work') last.entries.push(segment)
      else blocks.push({ kind: 'work', entries: [segment] })
    } else if (segment.kind !== 'text' || segment.content.trim()) blocks.push(segment)
  }
  return blocks
}

const dayNumber = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
const clock = (date: Date) => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

/** T3 Code's day-aware stamp: the time today, "yesterday at …", then the date (always DD/MM) and time. */
function dayAwareTime(at: number) {
  const date = new Date(at)
  const now = new Date()
  const days = dayNumber(now) - dayNumber(date)
  if (days <= 0) return clock(date)
  if (days === 1) return `yesterday at ${clock(date)}`
  const sameYear = date.getFullYear() === now.getFullYear()
  return `${date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', ...(sameYear ? {} : { year: 'numeric' }) })} ${clock(date)}`
}

function Timestamp({ at }: { at: number }) {
  const date = new Date(at)
  return (
    <Tooltip label={`${clock(date)}, ${date.toLocaleDateString(undefined, { dateStyle: 'long' })}`}>
      <time dateTime={date.toISOString()} className="text-xs text-ink-3 tabular-nums">{dayAwareTime(at)}</time>
    </Tooltip>
  )
}

function CopyMessage({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle')
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState('copied') }
    catch { setState('error') }
  }
  return <>
    <Tooltip label={state === 'copied' ? 'Copied' : 'Copy message'}>
      <Button variant="ghost" size="icon-xs" onClick={() => void copy()} aria-label={state === 'copied' ? 'Message copied' : 'Copy message'}>{state === 'copied' ? <Check className="text-green" /> : <Copy />}</Button>
    </Tooltip>
    {state === 'error' && <span role="status">Couldn’t copy. Select the text to copy it.</span>}
  </>
}

/** Copy and time, revealed on hover like T3 Code's message actions. */
const footer = 'flex h-6 items-center gap-2 text-xs text-ink-3 opacity-0 transition-opacity duration-200 group-hover/message:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100'

function foldLabel(interrupted: Props['interrupted'], duration?: number) {
  const time = duration !== undefined ? formatDuration(duration) : null
  if (interrupted === 'cancelled') return time ? `You stopped after ${time}` : 'You stopped this response'
  return time ? `Worked for ${time}` : 'Worked'
}

export default function Message({ id, role, segments, details, priorTurns = [], streaming, interrupted, startedAt, endedAt, formDisabled, onWorkToggle, onFormSubmit, onFormCancel, estimateValues, onEstimateChange, onAsk }: Props) {
  const content = segments.flatMap(segment => segment.kind === 'text' ? [segment.content] : []).join('\n\n')
  // An interrupted turn opens its work so the partial steps stay in view.
  const [foldToggled, setFoldOpen] = useState<boolean | null>(null)
  const foldOpen = foldToggled ?? Boolean(interrupted)

  if (role === 'user') return (
    <article aria-label="Your message" data-prompt-id={id} className="group/message flex scroll-mt-6 flex-col items-end">
      <div className="max-w-[90%] rounded-[16px] bg-hover-2/70 px-3.5 py-2 text-[14px] leading-[1.625] break-words whitespace-pre-wrap text-ink sm:max-w-[85%]">
        {tokenize(content).map((token, index) => <span key={index} className={token.kind === 'mention' ? 'rounded-chip bg-accent-tint px-0.5 text-accent-ink' : undefined}>{token.text}</span>)}
      </div>
      <div className={`${footer} mt-0.5 pe-1`}>
        {startedAt !== undefined && <Timestamp at={startedAt} />}
        <CopyMessage text={content} />
      </div>
    </article>
  )

  const sources = [...priorTurns.flatMap(turn => turn.details?.sources ?? []), ...(details?.sources ?? [])]
  const particulars = details?.vessels.map((vessel, index) => <VesselCard key={index} vessel={vessel} />)
  const blocks = toBlocks(segments)
  const render = (block: Block, index: number) => {
    const last = index === blocks.length - 1
    if (block.kind === 'work') return streaming && last ? <LiveWork key={index} entries={block.entries} /> : <WorkGroup key={index} entries={block.entries} />
    if (block.kind === 'text') return <Markdown key={index} content={block.content} streaming={streaming && last} />
    if (block.kind === 'estimate') return <EstimateCard key={block.estimate.toolCallId} estimate={block.estimate} values={estimateValues(block.estimate)} busy={formDisabled} onChange={values => onEstimateChange(block.estimate.toolCallId, values)} onAsk={onAsk} />
    return <FormCard key={block.formCard.toolCallId} formCard={block.formCard} disabled={formDisabled} onSubmit={(data, note) => onFormSubmit?.(block.formCard.toolCallId, data, note)} onCancel={note => onFormCancel?.(block.formCard.toolCallId, note)} />
  }

  let body
  if (streaming) {
    body = <>
      <WorkingHeader since={startedAt} />
      {particulars}
      {blocks.map(render)}
      {!blocks.length && <ThinkingRow />}
    </>
  } else {
    // A finished turn folds its work, and any interim text, behind one line above the answer.
    const answer = blocks.findLastIndex(block => block.kind === 'text')
    const folded = new Set(blocks.flatMap((block, index) => block.kind === 'work' || (block.kind === 'text' && index < answer) ? [index] : []))
    const hasWork = priorTurns.length > 0 || blocks.some(block => block.kind === 'work')
    // Sum active time only. The gaps between turns belong to the person filling out the form.
    const duration = startedAt && endedAt
      ? priorTurns.reduce((ms, turn) => ms + (turn.endedAt && turn.startedAt ? turn.endedAt - turn.startedAt : 0), endedAt - startedAt)
      : undefined
    body = hasWork ? <>
      <TurnFold label={foldLabel(interrupted, duration)} open={foldOpen} onToggle={() => { onWorkToggle(); setFoldOpen(!foldOpen) }}>
        {priorTurns.map(turn => (
          <div key={turn.id} className="flex flex-col gap-3">
            {turn.details?.vessels.map((vessel, index) => <VesselCard key={index} vessel={vessel} />)}
            {toBlocks(turn.segments).map(render)}
          </div>
        ))}
        {blocks.map((block, index) => folded.has(index) ? render(block, index) : null)}
      </TurnFold>
      {particulars}
      {blocks.map((block, index) => folded.has(index) ? null : render(block, index))}
    </> : blocks.map(render)
  }

  return (
    <article aria-label="Berthwise response" className="group/message min-w-0">
      <h3 className="sr-only">Berthwise</h3>
      <div className="flex flex-col gap-3">{body}</div>
      <div className="mt-1 flex items-center gap-2">
        {sources.length > 0 && <Sources sources={sources} />}
        {!streaming && (
          <div className={footer}>
            {content.trim() && <CopyMessage text={content} />}
            {endedAt !== undefined && <Timestamp at={endedAt} />}
          </div>
        )}
      </div>
    </article>
  )
}
