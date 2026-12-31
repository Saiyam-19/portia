'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Anchor, BookOpen, Brain, Calculator, ChevronRight, Hammer, NotebookPen, Ship, SquareTerminal, Wrench, X, type LucideIcon } from 'lucide-react'
import { Markdown } from '@/components/berthwise/markdown'
import { cn } from '@/lib/utils'
import type { Segment } from './chat-view'

export type WorkEntry = Extract<Segment, { kind: 'reasoning' | 'tool' }>
type Tool = Extract<Segment, { kind: 'tool' }>

/* ── what each tool reads as, mid-flight and afterwards ─────────────────── */

const TOOLS: Record<string, { icon: LucideIcon; active: string; done: string }> = {
  bash: { icon: SquareTerminal, active: 'Working in the workspace', done: 'Worked in the workspace' },
  calculate_charge_batch: { icon: Calculator, active: 'Calculating charges', done: 'Calculated charges' },
  show_estimate: { icon: Calculator, active: 'Building the estimate', done: 'Built the estimate' },
  update_estimate: { icon: Calculator, active: 'Updating the estimate', done: 'Updated the estimate' },
  consult_port_agent: { icon: Anchor, active: 'Consulting the port agent', done: 'Consulted the port agent' },
  search_vessels: { icon: Ship, active: 'Searching vessels', done: 'Searched vessels' },
  get_vessel: { icon: Ship, active: 'Checking vessel details', done: 'Checked vessel details' },
  remember_memory: { icon: BookOpen, active: 'Saving to memory', done: 'Saved to memory' },
  recall_memory: { icon: BookOpen, active: 'Checking memory', done: 'Checked memory' },
  forget_memory: { icon: BookOpen, active: 'Updating memory', done: 'Updated memory' },
  write_scratchpad: { icon: NotebookPen, active: 'Taking notes', done: 'Took notes' },
  read_scratchpad: { icon: NotebookPen, active: 'Reading notes', done: 'Read notes' },
}
const OTHER_TOOL = { icon: Wrench, active: 'Using a tool', done: 'Used a tool' }
const tool = (name: string) => TOOLS[name] ?? OTHER_TOOL

const toolLabel = (entry: Tool) => entry.status === 'running' ? tool(entry.tool).active : tool(entry.tool).done

/* ── reasoning text, flattened for one-line labels ─────────────────────── */

export const flatten = (markdown: string) => markdown
  .slice(0, 4000)
  .replace(/```[\s\S]*?(```|$)/g, ' ')
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/[*_`#>~]+/g, '')
  .replace(/\s+/g, ' ')
  .trim()

/** The newest thought's heading or first sentence: what the model is on right now. */
function thoughtLine(markdown: string) {
  const heading = markdown.trimStart().match(/^\*\*(.+?)\*\*/)
  if (heading) return heading[1]!.trim()
  const text = flatten(markdown)
  return text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text
}

/* ── durations ─────────────────────────────────────────────────────────── */

export function formatDuration(ms: number) {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`
  const s = ms / 1000
  if (s < 10) return `${s.toFixed(1)}s`
  if (s < 60) return `${Math.floor(s)}s`
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = Math.floor(s % 60)
  return h ? `${h}h ${m}m ${r}s` : `${m}m ${r}s`
}

const elapsed = (since: number) => {
  const ms = Date.now() - since
  return ms < 60_000 ? `${Math.max(0, Math.floor(ms / 1000))}s` : formatDuration(ms)
}

/** "Working for 12s", ticking once a second straight into the DOM so the transcript never re-renders for it. */
function WorkingTimer({ since }: { since?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!since) return
    const tick = () => { if (ref.current) ref.current.textContent = `Working for ${elapsed(since)}` }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [since])
  return <span ref={ref}>{since ? `Working for ${elapsed(since)}` : 'Working…'}</span>
}

/* ── primitives ────────────────────────────────────────────────────────── */

/** Beautiful UI's shimmer: a bright band sweeping a muted label while the agent works. */
export function Shimmer({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('shimmer-label', className)}>{children}</span>
}

/** Height-animated disclosure body (grid rows 0fr → 1fr), as in Beautiful UI's Thinking trace. */
function Reveal({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  return (
    <div className="reveal grid" data-open={open || undefined} inert={!open}>
      <div className={cn('min-h-0 overflow-hidden', className)}>{children}</div>
    </div>
  )
}

const Chevron = ({ open }: { open: boolean }) => (
  <ChevronRight className={cn('size-3.5 shrink-0 text-ink-3 transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-90')} aria-hidden="true" />
)

const rowButton = 'group/row flex min-h-7 w-full min-w-0 items-center gap-2 rounded-[7px] px-1.5 text-left text-[13px] leading-relaxed transition-colors duration-100 hover:bg-hover-2/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent'

/* ── one step: a thought or a tool call ────────────────────────────────── */

function EntryRow({ entry, live }: { entry: WorkEntry; live: boolean }) {
  const [open, setOpen] = useState(false)
  if (entry.kind === 'tool') {
    const Icon = tool(entry.tool).icon
    const failed = entry.status === 'error'
    const label = toolLabel(entry)
    return (
      <div className="flex min-h-7 min-w-0 items-center gap-2 px-1.5 text-[13px] leading-relaxed" aria-label={failed ? `${label}, step failed` : label}>
        <Icon className="size-4 shrink-0 text-ink-3" strokeWidth={1.8} aria-hidden="true" />
        <span className={cn('min-w-0 truncate', failed ? 'font-medium text-destructive' : 'text-ink-2')}>
          {entry.status === 'running' ? <Shimmer>{label}</Shimmer> : label}
        </span>
        {failed && <X className="size-3 shrink-0 text-destructive/60" aria-hidden="true" />}
      </div>
    )
  }
  const thinking = live && !open
  const preview = flatten(entry.content) || (live ? 'Thinking' : 'Thought')
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className={rowButton}>
        <Brain className="size-4 shrink-0 text-ink-3" strokeWidth={1.8} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-ink-2">{open ? (live ? <Shimmer>Thinking</Shimmer> : 'Thought') : thinking ? <Shimmer>{preview}</Shimmer> : preview}</span>
        <Chevron open={open} />
      </button>
      <Reveal open={open}>
        <div className="ml-7 max-h-96 overflow-y-auto px-0.5 py-1 text-ink-2 select-text">
          <Markdown content={entry.content} streaming={live} size="sm" />
        </div>
      </Reveal>
    </div>
  )
}

/** The steps of a group, hung off a hairline like Beautiful UI's trace. */
function Trace({ entries, live }: { entries: WorkEntry[]; live: boolean }) {
  return (
    <ol aria-label="Steps" className="relative mt-0.5 ml-[13px] flex flex-col gap-0.5 border-l border-line pl-2.5">
      {entries.map((entry, index) => (
        <li key={entry.kind === 'tool' ? entry.id : `thought:${index}`} className="work-step">
          <EntryRow entry={entry} live={live && index === entries.length - 1} />
        </li>
      ))}
    </ol>
  )
}

/* ── a finished run of steps ───────────────────────────────────────────── */

/** "Thought and calculated charges (×2)": the two leading kinds of step, then a count of the rest. */
function summarize(entries: WorkEntry[]) {
  const buckets = new Map<string, number>()
  for (const entry of entries) {
    const key = entry.kind === 'reasoning' ? 'Thought' : tool(entry.tool).done
    buckets.set(key, (buckets.get(key) ?? 0) + 1)
  }
  const clauses = [...buckets].map(([label, count]) => count > 1 ? `${label} (×${count})` : label)
  const shown = clauses.slice(0, 2)
  const rest = [...buckets.values()].slice(2).reduce((sum, count) => sum + count, 0)
  if (rest) shown.push(`${rest} other ${rest === 1 ? 'step' : 'steps'}`)
  const parts = shown.map((clause, index) => index ? clause.charAt(0).toLowerCase() + clause.slice(1) : clause)
  return parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`
}

/** A brain for pure thought, the tool's own icon for one kind of call, a hammer for a mix. */
function GroupIcon({ entries }: { entries: WorkEntry[] }) {
  const tools = new Set(entries.flatMap(entry => entry.kind === 'tool' ? [entry.tool] : []))
  const Icon = !tools.size ? Brain : tools.size === 1 && entries.every(entry => entry.kind === 'tool') ? tool([...tools][0]!).icon : Hammer
  return <Icon className="size-4 shrink-0 text-ink-3" strokeWidth={1.8} aria-hidden="true" />
}

export function WorkGroup({ entries }: { entries: WorkEntry[] }) {
  const [open, setOpen] = useState(false)
  const only = entries.length === 1 ? entries[0] : undefined
  // A lone step stands as its own row.
  if (only) return <section aria-label="Activity" className="work-group"><EntryRow entry={only} live={false} /></section>
  const failed = entries.some(entry => entry.kind === 'tool' && entry.status === 'error')
  const label = summarize(entries)
  return (
    <section aria-label="Activity" className="work-group">
      <button type="button" aria-expanded={open} aria-label={failed ? `${label}, a step failed` : label} onClick={() => setOpen(value => !value)} className={rowButton}>
        <GroupIcon entries={entries} />
        <span className="min-w-0 truncate text-ink-2">{label}</span>
        {failed && <X className="size-3 shrink-0 text-destructive/60" aria-hidden="true" />}
        <Chevron open={open} />
      </button>
      <Reveal open={open}><Trace entries={entries} live={false} /></Reveal>
    </section>
  )
}

/* ── the run of steps happening now ────────────────────────────────────── */

/** The trailing steps of a running turn, folded into one row naming what is happening now. */
export function LiveWork({ entries }: { entries: WorkEntry[] }) {
  const [open, setOpen] = useState(false)
  const latest = entries.at(-1)!
  const thought = [...entries].reverse().find(entry => entry.kind === 'reasoning')
  const line = thought ? thoughtLine(thought.content) : ''
  const Icon = latest.kind === 'tool' ? tool(latest.tool).icon : Brain
  const label = latest.kind === 'tool' ? toolLabel(latest) : line || 'Thinking'
  const running = latest.kind === 'reasoning' || latest.status === 'running'
  return (
    <section aria-label="Activity" className="work-group">
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className={cn(rowButton, 'items-start py-1')}>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {latest.kind === 'tool' && line && (
            <span className="flex min-w-0 items-start gap-2 text-ink-3">
              <Brain className="mt-[3px] size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span className="line-clamp-2 min-w-0">{line}</span>
            </span>
          )}
          <span className="flex min-w-0 items-start gap-2">
            <Icon className="mt-[3px] size-4 shrink-0 text-ink-3" strokeWidth={1.8} aria-hidden="true" />
            <span role="status" className={cn('min-w-0 text-ink-2', latest.kind === 'reasoning' ? 'line-clamp-2' : 'truncate')}>
              {running ? <Shimmer>{label}</Shimmer> : label}
            </span>
          </span>
        </span>
        <span className="mt-[5px]"><Chevron open={open} /></span>
      </button>
      <Reveal open={open}><Trace entries={entries} live /></Reveal>
    </section>
  )
}

/** Before anything has streamed: the model is reasoning without a visible summary yet. */
export function ThinkingRow() {
  return (
    <div role="status" className="flex min-h-7 items-center gap-2 px-1.5 text-[13px]">
      <Brain className="size-4 shrink-0 text-ink-3" strokeWidth={1.8} aria-hidden="true" />
      <Shimmer>Thinking</Shimmer>
    </div>
  )
}

/* ── turn-level header: live timer, then the fold ──────────────────────── */

export function WorkingHeader({ since }: { since?: number }) {
  return (
    <div className="flex h-7 items-center border-b border-line pb-1 text-[13px] text-ink-3 tabular-nums" aria-live="off">
      <WorkingTimer since={since} />
    </div>
  )
}

export function TurnFold({ label, open, onToggle, children }: { label: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div>
      <div className="border-b border-line pb-1">
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex h-7 items-center gap-1 rounded-[7px] text-[13px] text-ink-3 tabular-nums transition-colors duration-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent">
          <span>{label}</span>
          <Chevron open={open} />
        </button>
      </div>
      <Reveal open={open} className="flex flex-col gap-3 pt-3">{children}</Reveal>
    </div>
  )
}
