'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { ChevronRight, Code2, Eye, FileImage, FileText, FileType2, Folder, FolderOpen, Search, X } from 'lucide-react'
import { Markdown } from '@/components/berthwise/markdown'
import { Button, Spinner, Tooltip } from '@/components/berthwise/ui/button'
import { ScrollArea } from '@/components/berthwise/ui/scroll-area'
import { fileSize } from '@/lib/artifacts/shared'
import { PORTS } from '@/lib/berthwise/ports'
import type { SourceFile } from '@/lib/maritime/source-files'
import { cn } from '@/lib/utils'
import { FormError, HeaderActions } from './parts'

const url = (path: string) => `/api/source-files/${path.split('/').map(encodeURIComponent).join('/')}`
const extension = (path: string) => path.slice(path.lastIndexOf('.') + 1)
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const portName = (slug: string) => PORTS.find(port => port.slug === slug)?.name ?? slug
/** What the agent reads first, then the originals, then the images taken from them. */
const ORDER = ['md', 'pdf']
const rank = (path: string) => (ORDER.indexOf(extension(path)) + ORDER.length + 1) % (ORDER.length + 1)

/** Loads once per URL. Every caller is keyed by it. */
function useFetched<T>(from: string, read: (response: Response) => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: string }>({})
  useEffect(() => {
    const stop = new AbortController()
    fetch(from, { signal: stop.signal })
      .then(async response => {
        if (!response.ok) throw new Error()
        setState({ data: await read(response) })
      })
      .catch(() => { if (!stop.signal.aborted) setState({ error: 'Couldn’t load this. Close it and try again.' }) })
    return () => stop.abort()
  }, [from, read])
  return state
}

const readFiles = (response: Response) => response.json() as Promise<SourceFile[]>
const readText = (response: Response) => response.text()

const Loading = () => <div role="status" aria-label="Loading" className="grid h-full place-items-center text-ink-3"><Spinner className="size-4" /></div>

const Notice = ({ title, children }: { title: string; children: ReactNode }) => <div className="grid h-full place-items-center p-6 text-center"><div>
  <p className="text-[13px] font-medium">{title}</p>
  <p className="mt-1 max-w-xs text-[12.5px] leading-5 text-ink-3">{children}</p>
</div></div>

export default function SourceFiles() {
  const { data: files, error } = useFetched('/api/source-files', readFiles)
  const [open, setOpen] = useState<string[]>([])
  const [active, setActive] = useState<string | null>(null)
  const [source, setSource] = useState(false)
  const [filter, setFilter] = useState('')
  if (error) return <div className="p-5"><FormError>{error}</FormError></div>
  if (!files) return <Loading />

  const show = (path: string) => { setOpen(now => now.includes(path) ? now : [...now, path]); setActive(path) }
  const close = (path: string) => {
    const left = open.filter(item => item !== path)
    setOpen(left)
    if (active === path) setActive(left[Math.min(open.indexOf(path), left.length - 1)] ?? null)
  }
  const term = filter.trim().toLowerCase()
  const matches = files.filter(({ path }) => `${path} ${portName(path.split('/')[0])}`.toLowerCase().includes(term))
  const folders = Map.groupBy(matches.toSorted((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path, undefined, { numeric: true })),
    ({ path }) => path.includes('/') ? path.split('/')[0] : '')
  const row = ({ path }: SourceFile) => <FileRow key={path} path={path} active={path === active} onOpen={() => show(path)} />

  return <div className="flex h-full min-h-0 flex-col md:flex-row">
    <HeaderActions>
      <span className="hidden text-[12px] text-ink-3 sm:inline">View only</span>
      {active && extension(active) === 'md' && <Tooltip label={source ? 'Show formatted' : 'Show Markdown source'} side="bottom" align="end">
        <Button variant="ghost" size="icon-sm" aria-label="Show Markdown source" aria-pressed={source} onClick={() => setSource(!source)}>{source ? <Eye /> : <Code2 />}</Button>
      </Tooltip>}
    </HeaderActions>
    <div className="flex max-h-[38%] shrink-0 flex-col border-line max-md:border-b md:max-h-none md:w-72 md:border-e">
      <div className="relative m-2 mb-1">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-3" />
        <input type="search" value={filter} onChange={event => setFilter(event.target.value)} aria-label="Filter files" placeholder="Filter files" autoComplete="off" spellCheck={false}
          className="h-8 w-full rounded-control bg-field ps-8 pe-2 text-[12.5px] outline-none shadow-hairline placeholder:text-ink-3 focus:ring-2 focus:ring-accent" />
      </div>
      <ScrollArea className="min-h-0 flex-1" viewportClassName="px-2 pb-3">
        <ul aria-label="Source files">
          {[...folders].filter(([slug]) => slug).sort(([a], [b]) => portName(a).localeCompare(portName(b))).map(([slug, items]) =>
            <PortFolder key={slug} slug={slug} count={items.length} forced={term !== ''}>{items.map(row)}</PortFolder>)}
          {folders.get('')?.map(row)}
        </ul>
        {!matches.length && <p role="status" className="px-2 py-3 text-[12.5px] text-ink-3">No files match.</p>}
      </ScrollArea>
    </div>
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {open.length > 0 && <div role="tablist" aria-label="Open files" className="scroll-none flex h-9 shrink-0 overflow-x-auto border-b border-line">
        {open.map(path => <div key={path} className={cn('group flex max-w-64 shrink-0 items-center border-e border-line pe-1 text-ink-3', path === active && 'bg-surface text-ink')}>
          <button type="button" role="tab" id={`tab-${path}`} aria-selected={path === active} aria-controls={`buffer-${path}`} title={path}
            onClick={() => setActive(path)} onAuxClick={event => { if (event.button === 1) close(path) }}
            className="flex h-full min-w-0 items-center gap-1.5 ps-3 pe-1.5 text-[12.5px]"><FileIcon path={path} /><span className="truncate">{fileName(path)}</span></button>
          <Button variant="ghost" size="icon-xs" aria-label={`Close ${fileName(path)}`} onClick={() => close(path)} className={path === active ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}><X /></Button>
        </div>)}
      </div>}
      {/* Open files stay mounted, so each keeps its scroll position or PDF page. */}
      {open.map(path => <div key={path} role="tabpanel" id={`buffer-${path}`} aria-labelledby={`tab-${path}`} hidden={path !== active} className="min-h-0 flex-1">
        <Buffer path={path} size={files.find(file => file.path === path)?.size ?? 0} source={source} />
      </div>)}
      {/* The margin stands in for the tab bar, so both notices sit at the same height. */}
      {!open.length && <div className="mt-9 min-h-0 flex-1"><Notice title="No file open">The agent answers from the Markdown files.</Notice></div>}
    </div>
  </div>
}

function FileIcon({ path }: { path: string }) {
  const type = extension(path)
  const Icon = type === 'md' ? FileType2 : type === 'pdf' ? FileText : FileImage
  return <Icon aria-hidden className={cn('size-3.5 shrink-0', type === 'md' ? 'text-accent' : type === 'pdf' ? 'text-red' : 'text-ink-3')} strokeWidth={1.8} />
}

function FileRow({ path, active, onOpen }: { path: string; active: boolean; onOpen: () => void }) {
  return <li><button type="button" onClick={onOpen} title={fileName(path)} aria-current={active || undefined}
    className="flex h-7 w-full items-center gap-1.5 rounded-[7px] px-2 text-left text-[12.5px] text-ink-2 hover:bg-hover-2 hover:text-ink aria-[current]:bg-hover-2 aria-[current]:text-ink">
    <FileIcon path={path} /><span className="truncate">{fileName(path)}</span>
  </button></li>
}

function PortFolder({ slug, count, forced, children }: { slug: string; count: number; forced: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(false)
  const open = opened || forced
  const Icon = open ? FolderOpen : Folder
  return <li>
    <button type="button" aria-expanded={open} title={slug} onClick={() => setOpened(!opened)} className="flex h-7 w-full items-center gap-1.5 rounded-[7px] px-1.5 text-left text-[12.5px] font-medium hover:bg-hover-2">
      <ChevronRight aria-hidden className={cn('size-3 shrink-0 text-ink-3 transition-transform motion-reduce:transition-none', open && 'rotate-90')} />
      <Icon aria-hidden className="size-3.5 shrink-0 text-ink-2" strokeWidth={1.8} /><span className="truncate">{portName(slug)}</span>
      <span className="ml-auto pe-0.5 text-[11px] font-normal text-ink-3 tabular-nums">{count}</span>
    </button>
    {open && <ul className="ml-[13px] border-s border-line-strong ps-1">{children}</ul>}
  </li>
}

function Buffer({ path, size, source }: { path: string; size: number; source: boolean }) {
  const type = extension(path)
  if (!size) return <Notice title="This file is empty">There is nothing in it for the agent to read.</Notice>
  if (type === 'md') return <MarkdownBuffer path={path} source={source} />
  if (type === 'pdf') return <iframe src={url(path)} title={fileName(path)} className="size-full border-0 bg-canvas" />
  // eslint-disable-next-line @next/next/no-img-element -- behind sign-in, so the image optimizer can't fetch it
  return <ScrollArea className="h-full" viewportClassName="p-5"><img src={url(path)} alt={`Image from ${path}`} className="mx-auto max-w-full rounded-card bg-white shadow-hairline" /><p className="mt-3 text-center text-[12px] text-ink-3">{fileSize(size)}</p></ScrollArea>
}

function MarkdownBuffer({ path, source }: { path: string; source: boolean }) {
  const { data: text, error } = useFetched(url(path), readText)
  if (error) return <div className="p-5"><FormError>{error}</FormError></div>
  if (text === undefined) return <Loading />
  if (source) return <ScrollArea className="h-full" viewportClassName="py-3">
    <ol className="font-mono text-[12px] leading-[19px] text-ink-2">{text.split('\n').map((line, index) => <li key={index} className="flex gap-4 pe-5">
      <span aria-hidden className="w-12 shrink-0 text-right text-ink-3/60 tabular-nums select-none">{index + 1}</span><span className="min-w-0 break-words whitespace-pre-wrap">{line}</span>
    </li>)}</ol>
  </ScrollArea>
  return <ScrollArea className="h-full" viewportClassName="px-6 py-5"><div className="mx-auto max-w-4xl"><Markdown content={text} /></div></ScrollArea>
}
