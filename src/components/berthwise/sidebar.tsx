'use client'

import { useRef, useState } from 'react'
import { Check, Files, PanelLeft, Pencil, Search, SquarePen, Trash2, X } from 'lucide-react'
export type Conversation = { id: string; title: string; updatedAt: number; pinned?: boolean }
import { cn } from '@/lib/utils'
import { Button, Tooltip } from '@/components/berthwise/ui/button'
import { GlideMenu } from '@/components/berthwise/ui/popover'
import { ScrollArea } from './ui/scroll-area'
import { LogoMark } from '@/components/landing/Logo'

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'flex size-6 items-center justify-center rounded-[7px] bg-ink text-canvas shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_1px_2px_rgb(0_0_0/0.2)]',
        className,
      )}
    >
      <LogoMark className="h-4 w-auto" aria-hidden />
    </span>
  )
}

const DAY = 24 * 3600_000

function bucket(c: Conversation, now: number) {
  if (c.pinned) return 'Pinned'
  const age = now - c.updatedAt
  if (age < DAY) return 'Today'
  if (age < 2 * DAY) return 'Yesterday'
  if (age < 7 * DAY) return 'Previous 7 days'
  return 'Older'
}

const ORDER = ['Pinned', 'Today', 'Yesterday', 'Previous 7 days', 'Older']

function Row({
  c,
  active,
  running,
  onSelect,
  onRename,
  onDelete,
}: {
  c: Conversation
  active: boolean
  running: boolean
  onSelect: () => void
  onRename: (title: string) => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const commit = (value: string) => {
    setEditing(false)
    const title = value.trim()
    if (title && title !== c.title) onRename(title)
  }
  const action =
    'flex size-6 items-center justify-center rounded-[6px] text-ink-3 transition-colors duration-100 hover:text-ink [&_svg]:size-3.5'

  return (
    <div
      data-menu-row
      className={cn('group relative z-10 flex h-7 items-center rounded-[7px]', active && 'bg-hover-2')}
    >
      {editing ? (
        <div
          className="mx-0.5 flex h-6 min-w-0 flex-1 items-center rounded-[6px] bg-surface shadow-[inset_0_0_0_1px_var(--line-strong)]"
          // Clicking away saves; moving focus to the save or cancel button does not.
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && commit(input.current?.value ?? '')}
        >
          <input
            ref={input}
            autoFocus
            defaultValue={c.title}
            maxLength={120}
            aria-label="Chat title"
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit(e.currentTarget.value)
              else if (e.key === 'Escape') {
                e.stopPropagation()
                setEditing(false)
              }
            }}
            className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-[12.5px] text-ink outline-none"
          />
          {/* preventDefault keeps focus in the field, so a click never counts as clicking away. */}
          <button type="button" aria-label="Save title" title="Save" className={cn(action, 'size-5')} onMouseDown={(e) => e.preventDefault()} onClick={() => commit(input.current?.value ?? '')}>
            <Check strokeWidth={2} />
          </button>
          <button type="button" aria-label="Cancel rename" title="Cancel" className={cn(action, 'mr-0.5 size-5')} onMouseDown={(e) => e.preventDefault()} onClick={() => setEditing(false)}>
            <X strokeWidth={2} />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={onSelect}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-full min-w-0 flex-1 items-center gap-2 px-2 text-left text-[12.5px] transition-colors duration-150 group-focus-within:pr-15 group-hover:pr-15',
              active ? 'font-medium text-ink' : 'text-ink-2 hover:text-ink',
            )}
          >
            {running && (
              <span className="relative flex size-1.5 shrink-0">
                <span className="absolute inset-0 rounded-full bg-accent" style={{ animation: 'pulse-dot 1.2s ease-in-out infinite' }} />
              </span>
            )}
            <span className="truncate">{c.title}</span>
          </button>
          <div className="pointer-events-none absolute right-0.5 flex items-center opacity-0 transition-opacity duration-150 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
            <button
              type="button"
              aria-label={`Rename ${c.title}`}
              title="Rename"
              className={action}
              onClick={() => setEditing(true)}
            >
              <Pencil strokeWidth={1.9} />
            </button>
            <button
              type="button"
              aria-label={`Delete ${c.title}`}
              title="Delete"
              className={cn(action, 'hover:text-red')}
              onClick={onDelete}
            >
              <Trash2 strokeWidth={1.9} />
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export function Sidebar({
  conversations,
  activeId,
  running,
  onSelect,
  onRename,
  onDelete,
  onNew,
  onCollapse,
  searchRef,
  account,
  footer,
  loading,
  onArtifacts,
  artifactsActive,
}: {
  account: React.ReactNode
  footer?: React.ReactNode
  loading?: boolean
  conversations: Conversation[]
  activeId: string | null
  running: Set<string>
  onSelect: (id: string) => void
  onRename: (id: string, title: string) => void
  onDelete: (c: Conversation) => void
  onNew: () => void
  onCollapse: () => void
  searchRef: React.RefObject<HTMLInputElement | null>
  onArtifacts?: () => void
  artifactsActive?: boolean
}) {
  const [query, setQuery] = useState('')
  const [now] = useState(() => Date.now())
  const q = query.trim().toLowerCase()
  const filtered = conversations
    .filter((c) => !q || c.title.toLowerCase().includes(q))
    .sort((a, b) => b.updatedAt - a.updatedAt)
  const groups = ORDER.map((label) => ({ label, items: filtered.filter((c) => bucket(c, now) === label) })).filter(
    (g) => g.items.length,
  )

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2.5 px-3.5">
        <Logo />
        <Tooltip label="Close sidebar" side="bottom" align="end" className="ml-auto">
          <Button variant="ghost" size="icon-sm" aria-label="Close sidebar" onClick={onCollapse}>
            <PanelLeft strokeWidth={1.8} />
          </Button>
        </Tooltip>
      </div>

      <div className="flex flex-col gap-1 px-2.5 pt-1 pb-2">
        {onArtifacts && <Button variant="ghost" size="sm" className={`w-full justify-start ${artifactsActive ? 'bg-hover-2 text-ink' : ''}`} leading={<Files strokeWidth={1.9} />} onClick={onArtifacts} aria-current={artifactsActive ? 'page' : undefined}>Artifacts</Button>}
        <div className="flex items-center gap-1">
          <label className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-control px-2.5 text-ink-3 transition-[background-color,box-shadow] duration-150 hover:bg-hover-2/60 focus-within:bg-surface focus-within:shadow-[inset_0_0_0_1px_var(--line-strong)]">
            <Search className="size-3.5 shrink-0" strokeWidth={2} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && (setQuery(''), e.currentTarget.blur())}
              placeholder="Search chats"
              aria-label="Search chats"
              className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-3"
            />
            {query ? (
              <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="text-ink-3 hover:text-ink">
                <X className="size-3.5" strokeWidth={2} />
              </button>
            ) : (
              <span className="text-[10.5px]">Ctrl K</span>
            )}
          </label>
          <Tooltip label="New chat" kbd={['Ctrl', '⇧', 'O']} side="bottom" align="end">
            <Button variant="ghost" size="icon-sm" aria-label="New chat" onClick={onNew}>
              <SquarePen strokeWidth={1.9} />
            </Button>
          </Tooltip>
        </div>
      </div>

      <ScrollArea className="flex-1" viewportClassName="fade-bottom px-2.5 pb-6">
        {groups.length === 0 && (
          <div className="px-2 py-8 text-center text-[12.5px] text-ink-3" style={{ animation: 'fade-in 200ms both' }}>
            {loading ? 'Loading chats…' : query ? `No chats match “${query}”` : 'Your conversations will appear here.'}
          </div>
        )}
        {groups.map((g) => (
          <div key={g.label} className="mt-3 first:mt-1">
            <div className="flex h-6 items-center px-2 text-[11px] font-medium text-ink-3">{g.label}</div>
            <GlideMenu className="flex flex-col gap-px" highlightClassName="inset-x-0 rounded-[7px] bg-hover-2/70">
              {g.items.map((c) => (
                <Row
                  key={c.id}
                  c={c}
                  active={c.id === activeId}
                  running={running.has(c.id)}
                  onSelect={() => onSelect(c.id)}
                  onRename={(title) => onRename(c.id, title)}
                  onDelete={() => onDelete(c)}
                />
              ))}
            </GlideMenu>
          </div>
        ))}
        {footer}
      </ScrollArea>

      <div className="flex shrink-0 flex-col gap-1 border-t border-line px-2.5 py-2">
        {account}
      </div>
    </div>
  )
}
