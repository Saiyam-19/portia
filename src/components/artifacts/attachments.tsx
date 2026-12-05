'use client'

import { useRef, useState, type CSSProperties } from 'react'
import { usePaginatedQuery } from 'convex-helpers/react/cache/hooks'
import { Check, FileText, Paperclip, Search, X } from 'lucide-react'
import { api } from '../../../convex/_generated/api'
import { Button } from '@/components/berthwise/ui/button'
import { cn } from '@/lib/utils'
import { FileDialog } from './file-dialog'
import { useArtifactUpload } from './use-artifact-upload'
import { ARTIFACT_ACCEPT, fileSize, MAX_TURN_ATTACHMENTS, type ArtifactRef } from '@/lib/artifacts/shared'

export function AttachmentChips({ files, onRemove }: { files: ArtifactRef[]; onRemove?: (id: string) => void }) {
  if (!files.length) return null
  return <ul aria-label="Attached files" className="flex flex-wrap gap-1.5">
    {files.map(file => <li key={file.id} className="flex h-7 max-w-full items-center gap-1.5 rounded-control bg-field px-2 text-xs text-ink-2 shadow-hairline">
      <FileText className="size-3.5 shrink-0 text-ink-3" aria-hidden="true" />
      <a className="min-w-0 truncate hover:text-accent-ink" href={`/api/artifacts/${encodeURIComponent(file.id)}`} target="_blank" rel="noreferrer" title={file.name}>{file.name}</a>
      {onRemove && <button type="button" className="shrink-0 rounded p-0.5 text-ink-3 hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent" aria-label={`Remove ${file.name}`} onClick={() => onRemove(file.id)}><X className="size-3" /></button>}
    </li>)}
  </ul>
}

/**
 * Picks the message's attachments. Choices and uploads are staged here and only reach the composer
 * on Attach, so several files can be uploaded, chosen and unchosen in one visit.
 */
export function AttachmentPicker({ open, onOpenChange, selected, onAttach }: { open: boolean; onOpenChange: (open: boolean) => void; selected: ArtifactRef[]; onAttach: (files: ArtifactRef[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(selected)
  const [search, setSearch] = useState('')
  const [wasOpen, setWasOpen] = useState(open)
  const uploader = useArtifactUpload()
  // Each visit starts from what the message has attached now.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) { setDraft(selected); setSearch(''); uploader.setError('') }
  }
  const full = draft.length >= MAX_TURN_ATTACHMENTS
  const toggle = (file: ArtifactRef) => setDraft(files => files.some(item => item.id === file.id) ? files.filter(item => item.id !== file.id) : [...files, file].slice(0, MAX_TURN_ATTACHMENTS))
  const upload = async (files: File[]) => {
    if (files.length + draft.length > MAX_TURN_ATTACHMENTS) { uploader.setError(`Attach at most ${MAX_TURN_ATTACHMENTS} files per message. Unselect some first.`); return }
    const saved = await uploader.upload(files)
    setDraft(current => [...current, ...saved.filter(file => !current.some(item => item.id === file.id))].slice(0, MAX_TURN_ATTACHMENTS))
  }
  return <FileDialog open={open} onOpenChange={onOpenChange} title="Attach files" description={`Choose files or upload new ones. Uploaded files are accessible to anyone with their link. Up to ${MAX_TURN_ATTACHMENTS} per message.`}
    toolbar={<div className="flex gap-2">
      <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-control bg-field px-2.5 text-ink-3 shadow-hairline"><Search className="size-3.5" aria-hidden="true" /><input autoFocus aria-label="Search uploaded files" placeholder="Search your files" value={search} onChange={event => setSearch(event.target.value)} maxLength={180} className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-2" /></label>
      <input ref={input} type="file" multiple accept={ARTIFACT_ACCEPT} className="hidden" aria-label="Upload attachments" onChange={event => { void upload(Array.from(event.target.files ?? [])); event.target.value = '' }} />
      {/* A fixed width, so the progress label never resizes the toolbar. */}
      <Button variant="secondary" size="sm" className="h-8 w-40" loading={uploader.busy} disabled={full} leading={<Paperclip />} onClick={() => input.current?.click()}>
        {uploader.busy ? uploader.progress >= 100 ? 'Preparing…' : `Uploading ${uploader.progress}%` : 'Upload from device'}
      </Button>
    </div>}
    footer={<div className="flex items-center gap-2">
      {uploader.error ? <p role="alert" className="min-w-0 flex-1 text-xs artifact-error">{uploader.error}</p> : <p className="min-w-0 flex-1 text-xs text-ink-3">{draft.length} of {MAX_TURN_ATTACHMENTS} selected</p>}
      <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
      <Button variant="primary" size="sm" disabled={uploader.busy} onClick={() => { onAttach(draft); onOpenChange(false) }}>{draft.length ? `Attach ${draft.length === 1 ? '1 file' : `${draft.length} files`}` : 'Attach'}</Button>
    </div>}>
    <SavedFiles search={search} selected={draft} full={full} onToggle={toggle} />
  </FileDialog>
}

const SKELETON_WIDTHS = ['46%', '62%', '38%', '54%']

/** Shaped like the file rows below it, so the list swaps in without anything moving. */
function FileRowsSkeleton() {
  return <div role="status" aria-label="Loading files" aria-busy="true" className="space-y-0.5">
    {SKELETON_WIDTHS.map((width, index) => <div key={width} aria-hidden="true" className="flex items-center gap-2.5 px-2 py-1.5">
      <span className="skeleton-block size-4 shrink-0" style={{ '--i': index * 3 } as CSSProperties} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px]"><span className="skeleton-block h-[0.8em] align-middle" style={{ width, '--i': index * 3 + 1 } as CSSProperties} /></span>
        <span className="block text-[11.5px]"><span className="skeleton-block h-[0.8em] w-[22%] align-middle" style={{ '--i': index * 3 + 2 } as CSSProperties} /></span>
      </span>
    </div>)}
  </div>
}

function SavedFiles({ search, selected, full, onToggle }: { search: string; selected: ArtifactRef[]; full: boolean; onToggle: (file: ArtifactRef) => void }) {
  const files = usePaginatedQuery(api.artifacts.list, { search }, { initialNumItems: 20 })
  // While a new search loads, keep showing the last results instead of flashing the skeleton.
  const [last, setLast] = useState<typeof files.results | null>(null)
  const loading = files.status === 'LoadingFirstPage'
  if (!loading && last !== files.results) setLast(files.results)
  const results = loading ? last : files.results
  if (!results) return <FileRowsSkeleton />
  if (!results.length) return <p className="py-8 text-center text-sm text-ink-3">{search ? 'No matching files.' : 'Your uploaded files will appear here.'}</p>
  return <>
    <ul aria-label="Your files" aria-busy={loading || undefined} className={cn('space-y-0.5 transition-opacity', loading && 'opacity-60')}>
      {results.map(file => {
        const checked = selected.some(item => item.id === file.id)
        return <li key={file.id}><button type="button" role="checkbox" aria-checked={checked} disabled={file.status !== 'ready' || (!checked && full)} onClick={() => onToggle(file)} className="flex w-full items-center gap-2.5 rounded-control px-2 py-1.5 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-50 aria-checked:bg-accent-tint">
          <FileText className="size-4 shrink-0 text-ink-3" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="block truncate text-[13px] text-ink">{file.name}</span><span className="block text-[11.5px] text-ink-3">{fileSize(file.size)} · {file.status === 'ready' ? 'Ready' : file.status === 'processing' ? 'Preparing text view' : file.status === 'deleting' ? 'Deletion pending' : file.status === 'uploading' ? 'Upload pending' : 'Needs retry'}</span></span>
          <span aria-hidden="true" className={cn('flex size-4 shrink-0 items-center justify-center rounded-[5px] shadow-[inset_0_0_0_1px_var(--line-strong)]', checked && 'bg-accent text-white shadow-none')}>{checked && <Check className="size-3" strokeWidth={3} />}</span>
        </button></li>
      })}
    </ul>
    {files.status === 'CanLoadMore' && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => files.loadMore(20)}>Load more files</Button>}
  </>
}
