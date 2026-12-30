'use client'

import { useEffect, useRef, useState } from 'react'
import { useMutation, usePaginatedQuery } from 'convex/react'
import Link from 'next/link'
import { FileTree, TreeFile, type DraftFiles, type FileActions } from './file-tree'
import { Download, FileText, Info, Maximize2, PanelRight, X, Loader2, Pencil, RefreshCw, Search, Trash2, Upload } from 'lucide-react'
import { api } from '../../../convex/_generated/api'
import type { Id } from '../../../convex/_generated/dataModel'
import WorkspaceHeader from '@/components/dashboard/workspace-header'
import { Button, Tooltip } from '@/components/berthwise/ui/button'
import { Markdown } from '@/components/berthwise/markdown'
import { responseError } from '@/lib/chat/stream-client'
import { ARTIFACT_ACCEPT, fileSize, MAX_TURN_ATTACHMENTS, type ArtifactRef } from '@/lib/artifacts/shared'
import { FileDialog } from './file-dialog'
import { useArtifactUpload } from './use-artifact-upload'
import { ScrollArea } from '@/components/berthwise/ui/scroll-area'
import { cn } from '@/lib/utils'

export type ArtifactItem = ArtifactRef & { status: 'uploading' | 'processing' | 'ready' | 'error' | 'deleting'; hasOriginal: boolean; error: string | null; createdAt: number; updatedAt: number }

export default function ArtifactsView({ panel }: { panel?: DraftFiles & { close: () => void } }) {
  const [search, setSearch] = useState('')
  const files = usePaginatedQuery(api.artifacts.list, { search }, { initialNumItems: 30 })
  const rename = useMutation(api.artifacts.rename)
  const upload = useArtifactUpload()
  const input = useRef<HTMLInputElement>(null)
  const replaceId = useRef<string | undefined>(undefined)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [preview, setPreview] = useState<ArtifactItem | null>(null)
  const [markdown, setMarkdown] = useState('')
  const [previewError, setPreviewError] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const previewRequest = useRef<AbortController | null>(null)
  useEffect(() => () => previewRequest.current?.abort(), [])
  const [editing, setEditing] = useState<ArtifactItem | null>(null)
  const [name, setName] = useState('')
  const [deleting, setDeleting] = useState<ArtifactItem | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [dragging, setDragging] = useState(false)

  const chooseUpload = (id?: string) => {
    replaceId.current = id
    if (input.current) { input.current.multiple = !id; input.current.click() }
  }
  const showPreview = async (file: ArtifactItem) => {
    previewRequest.current?.abort()
    const controller = new AbortController()
    previewRequest.current = controller
    setPreview(file); setMarkdown(''); setPreviewError(''); setPreviewLoading(true)
    try {
      const response = await fetch(`/api/artifacts/${file.id}?view=markdown`, { cache: 'no-store', signal: controller.signal })
      if (!response.ok) throw new Error(await responseError(response, 'Could not load the text view. Try again.'))
      const text = await response.text()
      if (!controller.signal.aborted) setMarkdown(text)
    } catch (cause) { if (!controller.signal.aborted) setPreviewError(cause instanceof Error ? cause.message : 'Could not load this file.') }
    finally { if (!controller.signal.aborted) setPreviewLoading(false) }
  }
  const requestAction = async (file: ArtifactItem, method: 'DELETE' | 'POST') => {
    setBusyId(file.id); setError(''); upload.setError('')
    try {
      const response = await fetch(`/api/artifacts/${file.id}`, { method })
      if (!response.ok) throw new Error(await responseError(response, 'Could not update the file. Try again.'))
      if (method === 'DELETE') panel?.setAttachments(current => current.filter(item => item.id !== file.id))
      setDeleting(null)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update the file.') }
    finally { setBusyId(null) }
  }
  const saveName = async () => {
    if (!editing || !name.trim()) return
    setBusyId(editing.id); setError('')
    try {
      await rename({ artifactId: editing.id as Id<'artifacts'>, name: name.trim() })
      panel?.setAttachments(current => current.map(item => item.id === editing.id ? { ...item, name: name.trim() } : item))
      setEditing(null)
    }
    catch { setError('Could not rename this file. Please try again.') }
    finally { setBusyId(null) }
  }
  const canUpload = !upload.busy
  const uploadFiles = async (chosen: File[], id?: string) => {
    const saved = await upload.upload(chosen, id)
    if (id && saved[0]) panel?.setAttachments(current => current.map(item => item.id === id ? saved[0] : item))
    // Close once everything is ready; keep the dialog open to show what failed.
    if (!id && chosen.length && saved.length === chosen.length) {
      setUploadOpen(false)
      setSearch('')
    }
  }

  const openUpload = () => { upload.setError(''); setUploadOpen(true) }
  const row = (file: ArtifactItem) => <ArtifactRow key={file.id} file={file} draft={panel} busy={busyId === file.id || upload.busy}
    onPreview={() => void showPreview(file)} onReplace={() => chooseUpload(file.id)}
    onRename={() => { setError(''); setEditing(file); setName(file.name) }}
    onDelete={() => { setError(''); setDeleting(file) }} onRetry={() => void requestAction(file, 'POST')} />
  const searchField = <label className={cn('flex h-8 w-full items-center gap-2 rounded-control bg-field px-2.5 text-ink-3 shadow-hairline focus-within:ring-1 focus-within:ring-accent', !panel && 'order-last sm:order-none sm:w-72')}>
    <Search className="size-3.5" aria-hidden="true" />
    <input aria-label="Search files" placeholder="Search files" value={search} onChange={event => setSearch(event.target.value)}
      onKeyDown={event => { if (event.key === 'Escape' && search) { event.stopPropagation(); setSearch('') } }}
      maxLength={180} className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3" />
    {search && <button type="button" aria-label="Clear file search" onClick={() => setSearch('')}><X className="size-3.5" /></button>}
  </label>
  const empty = <div className="px-3 py-12 text-center">
    <FileText className="mx-auto mb-3 size-6 text-ink-3" strokeWidth={1.4} aria-hidden="true" />
    <h3 className="text-[13px] font-medium text-ink">{search ? 'No matching files' : 'No files yet'}</h3>
    <p className="mt-1 text-[13px] text-ink-3">{search ? 'Try a different filename.' : 'Upload files to use them in any chat.'}</p>
    {!search && panel && <Button size="sm" className="mt-4" leading={<Upload />} disabled={!canUpload} onClick={openUpload}>Upload files</Button>}
  </div>

  return <div className="relative flex h-full min-h-0 flex-col"
    onDragOver={event => {
      if (!panel || uploadOpen || !event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      if (canUpload) setDragging(true)
    }}
    onDragLeave={event => { if (panel && !uploadOpen && !event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false) }}
    onDrop={event => {
      if (!panel || uploadOpen || !event.dataTransfer.files.length) return
      event.preventDefault()
      setDragging(false)
      if (canUpload) void uploadFiles(Array.from(event.dataTransfer.files))
    }}>
    {panel && dragging && !uploadOpen && <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-card border border-dashed border-accent bg-surface/95 text-[13px] text-accent-ink">Drop to upload</div>}
    {panel ? <>
      <header className="flex h-11 shrink-0 items-center gap-0.5 px-3">
        <h2 className="mr-auto pl-1 text-[13px] font-medium text-ink">Files</h2>
        <Tooltip label="Upload files" side="bottom">
          <Button variant="ghost" size="icon-sm" aria-label="Upload files" disabled={!canUpload} onClick={openUpload}>{upload.busy ? <Loader2 className="animate-spin" /> : <Upload />}</Button>
        </Tooltip>
        <Tooltip label="Open files page" side="bottom"><Link href="/dashboard/artifacts" aria-label="Open files page" className="grid size-7 place-items-center rounded-control text-ink-2 hover:bg-hover-2"><Maximize2 className="size-3.5" /></Link></Tooltip>
        <Tooltip label="Close files" side="bottom" align="end"><Button variant="ghost" size="icon-sm" aria-label="Close files" onClick={panel.close}><PanelRight strokeWidth={1.8} /></Button></Tooltip>
      </header>
      <div className="px-3 pt-1 pb-2">{searchField}</div>
    </> : <WorkspaceHeader />}
    <input ref={input} className="hidden" type="file" multiple accept={ARTIFACT_ACCEPT} aria-label="Upload artifact files" onChange={event => { const chosen = Array.from(event.target.files ?? []); const id = replaceId.current; replaceId.current = undefined; void uploadFiles(chosen, id); event.target.value = '' }} />
        {(error || (!uploadOpen && upload.error)) && <p role="alert" className="mx-3 mt-3 text-[13px] artifact-error">{error || upload.error}</p>}
    <ScrollArea className="flex-1" viewportClassName={panel ? 'px-2 pb-5' : 'px-5 py-5 sm:px-8'}>
      <div className="mx-auto w-full max-w-5xl">
        {!panel && <div className="flex flex-wrap items-center gap-2">
          <div className="mr-auto flex items-center gap-1">
            <h1 className="text-lg font-semibold tracking-tight text-ink">Your files</h1>
            <Tooltip side="bottom" align="start" label={<span id="files-about" className="block w-56 py-0.5 leading-[18px] whitespace-normal">Upload documents once. Berthwise can read them in any of your chats, and attaching one to a message points it there.</span>}>
              <Button variant="ghost" size="icon-xs" aria-label="About your files" aria-describedby="files-about" className="text-ink-3"><Info /></Button>
            </Tooltip>
          </div>
          {searchField}
          <Button variant="primary" disabled={!canUpload} onClick={openUpload} leading={<Upload />}>{upload.busy ? 'Uploading…' : 'Upload files'}</Button>
        </div>}
        {files.status === 'LoadingFirstPage' ? <p role="status" className="py-12 text-center text-[13px] text-ink-3">Loading files…</p>
          : !files.results.length ? empty
          : panel ? <FileTree files={files.results} renderFile={row} />
          : <div className="mt-4 divide-y divide-line border-y border-line">{files.results.map(row)}</div>}
        {files.status === 'CanLoadMore' && <Button variant="ghost" size="sm" className="mt-3" onClick={() => files.loadMore(30)}>Load more files</Button>}
        {files.status === 'LoadingMore' && <p role="status" className="mt-3 text-[13px] text-ink-3">Loading more files…</p>}
      </div>
    </ScrollArea>
    <FileDialog open={uploadOpen} onOpenChange={open => { if (!upload.busy) { setDragging(false); setUploadOpen(open) } }} title="Upload files" description="Files and text views are encrypted and private to your account."
      footer={<div className="flex items-center gap-2">
        {upload.error ? <p role="alert" className="min-w-0 flex-1 text-xs artifact-error">{upload.error}</p> : <p className="min-w-0 flex-1 text-xs text-ink-3">Up to {MAX_TURN_ATTACHMENTS} files at a time.</p>}
        <Button variant="ghost" size="sm" disabled={upload.busy} onClick={() => setUploadOpen(false)}>Close</Button>
      </div>}>
      <button type="button" disabled={!canUpload} onClick={() => chooseUpload()}
        onDragOver={event => { if (event.dataTransfer.types.includes('Files') && canUpload) { event.preventDefault(); setDragging(true) } }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => { if (event.dataTransfer.files.length) { event.preventDefault(); setDragging(false); if (canUpload) void uploadFiles(Array.from(event.dataTransfer.files)) } }}
        className={`flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-card border border-dashed px-4 py-6 text-center text-[13px] focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default ${dragging ? 'border-accent bg-accent-tint text-accent-ink' : 'border-line-strong text-ink-3 hover:bg-hover'}`}>
        {upload.busy
          ? <span role="status" className="flex items-center gap-2"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" />{upload.progress >= 100 ? 'Upload complete. Preparing text view…' : `Uploading… ${upload.progress}%`}</span>
          : <><Upload className="size-5" aria-hidden="true" /><span className="font-medium text-ink">Drop files here, or click to browse</span><span className="text-[12px]">PDF, Word, Excel, text and images · up to 16 MB each</span></>}
      </button>
    </FileDialog>
    <FileDialog open={!!preview} onOpenChange={open => { if (!open) { previewRequest.current?.abort(); setPreview(null) } }} title={preview?.name ?? 'File preview'} description="Text view used by Berthwise. Download the original to check its layout and figures.">
      {previewLoading ? <p role="status" className="py-10 text-center text-sm text-ink-3">Loading text view…</p> : previewError ? <p role="alert" className="text-sm artifact-error">{previewError}</p> : <Markdown content={markdown} />}
      {preview && <a className="mt-4 inline-flex items-center gap-1.5 text-[13px] text-accent-ink underline underline-offset-4" href={`/api/artifacts/${preview.id}`} target="_blank" rel="noreferrer"><Download className="size-3.5" />Download original</a>}
    </FileDialog>
    <FileDialog open={!!editing} onOpenChange={open => { if (!open && !busyId) setEditing(null) }} title="Rename file" description="Change the display name. The original contents stay the same.">
      <form onSubmit={event => { event.preventDefault(); void saveName() }}><label className="block text-xs font-medium text-ink-2" htmlFor="artifact-name">Filename</label><input id="artifact-name" autoFocus required maxLength={180} value={name} onChange={event => setName(event.target.value)} className="mt-1.5 h-8 w-full rounded-control bg-field px-2.5 text-[13px] text-ink shadow-hairline outline-none focus:ring-2 focus:ring-accent" />{error && <p role="alert" className="mt-3 text-sm artifact-error">{error}</p>}<div className="mt-4 flex justify-end gap-2"><Button type="button" variant="ghost" size="sm" disabled={!!busyId} onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" variant="primary" size="sm" disabled={!!busyId || !name.trim()}>{busyId ? 'Saving…' : 'Save name'}</Button></div></form>
    </FileDialog>
    <FileDialog open={!!deleting} onOpenChange={open => { if (!open && !busyId) setDeleting(null) }} title="Delete file?" description={`Remove ${deleting?.name ?? 'this file'} and its text view. Existing chat messages remain; future file access ends.`}>
      {error && <p role="alert" className="mb-4 text-sm artifact-error">{error}</p>}<div className="flex justify-end gap-2"><Button variant="ghost" size="sm" disabled={!!busyId} onClick={() => setDeleting(null)}>Keep file</Button><Button variant="destructive" size="sm" disabled={!!busyId} onClick={() => deleting && void requestAction(deleting, 'DELETE')}>{busyId ? 'Deleting…' : 'Delete file'}</Button></div>
    </FileDialog>
  </div>
}

export function ArtifactRow({ draft, ...actions }: FileActions & { draft?: DraftFiles }) {
  const { file, busy, onPreview, onRename, onReplace, onDelete, onRetry } = actions
  const [openedAt] = useState(() => Date.now())
  const [retryRevision, setRetryRevision] = useState(0)
  const processing = file.status === 'processing'
  const deleting = file.status === 'deleting'
  useEffect(() => {
    if (!processing) return
    const timer = setTimeout(() => setRetryRevision(file.updatedAt), Math.max(0, file.updatedAt + 300_000 - Date.now()))
    return () => clearTimeout(timer)
  }, [processing, file.updatedAt])
  const canRetry = file.hasOriginal && (file.status === 'error' || (processing && (file.updatedAt < openedAt - 300_000 || retryRevision === file.updatedAt)))
  if (draft) return <TreeFile {...actions} draft={draft} canRetry={canRetry} />
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 sm:flex-nowrap">
    <FileText className="hidden size-5 shrink-0 text-ink-3 sm:block" strokeWidth={1.5} aria-hidden="true" />
    <div className="min-w-0 flex-1 basis-[65%] sm:basis-auto"><button type="button" onClick={onPreview} disabled={file.status !== 'ready'} className="block max-w-full truncate text-left text-[13px] font-medium text-ink hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default" title={file.name}>{file.name}</button><p className="mt-0.5 text-[11.5px] text-ink-3">{fileSize(file.size)} · {new Date(file.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}</p>{file.error && <p className="mt-2 text-xs artifact-error">{file.error}</p>}</div>
    <span role={processing ? 'status' : undefined} className={`flex shrink-0 items-center gap-1.5 text-xs ${file.status === 'error' ? 'artifact-error' : 'text-ink-3'}`}>{processing && <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />}{file.status === 'ready' ? 'Ready' : processing ? 'Preparing text view' : deleting ? 'Deletion pending' : file.status === 'uploading' ? 'Upload pending' : 'Needs retry'}</span>
    <div className="ml-auto flex shrink-0 items-center gap-1">
      {canRetry && <Button variant="ghost" size="xs" disabled={busy} onClick={onRetry}>Retry</Button>}
      {!deleting && file.hasOriginal && <Tooltip label="Download original"><a aria-label={`Download ${file.name}`} href={`/api/artifacts/${file.id}`} target="_blank" rel="noreferrer" className="flex size-6 items-center justify-center rounded-[7px] text-ink-3 hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"><Download className="size-3.5" /></a></Tooltip>}
      <Tooltip label="Rename"><Button variant="ghost" size="icon-xs" aria-label={`Rename ${file.name}`} disabled={busy || deleting} onClick={onRename}><Pencil /></Button></Tooltip>
      <Tooltip label="Replace file"><Button variant="ghost" size="icon-xs" aria-label={`Replace ${file.name}`} disabled={busy || processing || deleting} onClick={onReplace}><RefreshCw /></Button></Tooltip>
      <Tooltip label={deleting ? 'Retry deletion' : 'Delete'}><Button variant="ghost" size="icon-xs" aria-label={`Delete ${file.name}`} disabled={busy} onClick={onDelete}><Trash2 /></Button></Tooltip>
    </div>
  </div>
}
