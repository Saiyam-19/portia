'use client'

import { useState, type Dispatch, type SetStateAction } from 'react'
import { DropdownMenu } from 'radix-ui'
import { Check, ChevronRight, Download, Ellipsis, FileImage, FileSpreadsheet, FileText, FileType2, Folder, FolderOpen, Loader2, Paperclip, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { Button, Tooltip } from '@/components/berthwise/ui/button'
import { fileExtension, fileSize, MAX_TURN_ATTACHMENTS, type ArtifactRef } from '@/lib/artifacts/shared'
import type { ArtifactItem } from './artifacts-view'

export type DraftFiles = {
  attachments: ArtifactRef[]
  setAttachments: Dispatch<SetStateAction<ArtifactRef[]>>
  disabled: boolean
}

export type FileActions = {
  file: ArtifactItem
  busy: boolean
  onPreview: () => void
  onRename: () => void
  onReplace: () => void
  onDelete: () => void
  onRetry: () => void
}

const groups = [
  { name: 'Documents', extensions: ['pdf', 'docx'], icon: FileText },
  { name: 'Spreadsheets', extensions: ['csv', 'xlsx'], icon: FileSpreadsheet },
  { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'], icon: FileImage },
  { name: 'Text & data', extensions: [], icon: FileType2 },
]

function groupFor(file: ArtifactItem) {
  const extension = fileExtension(file.name)
  return groups.find(group => group.extensions.includes(extension)) ?? groups[groups.length - 1]
}

// Arc UI's expandable file tree pattern, with disclosure buttons and separate row actions.
export function FileTree({ files, renderFile }: { files: ArtifactItem[]; renderFile: (file: ArtifactItem) => React.ReactNode }) {
  const [collapsed, setCollapsed] = useState<string[]>([])
  return groups.map(group => {
    const items = files.filter(file => groupFor(file) === group)
    if (!items.length) return null
    const open = !collapsed.includes(group.name)
    const Icon = open ? FolderOpen : Folder
    return <section key={group.name} className="mb-1">
      <button type="button" aria-expanded={open}
        onClick={() => setCollapsed(open ? [...collapsed, group.name] : collapsed.filter(name => name !== group.name))}
        className="flex h-8 w-full items-center gap-2 rounded-control px-2 text-[12.5px] font-medium text-ink hover:bg-hover-2 focus-visible:outline-accent">
        <ChevronRight className={`size-3 text-ink-3 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
        <Icon className="size-4 text-ink-2" strokeWidth={1.7} />
        {group.name}
        <span className="ml-auto pr-1 text-[11px] font-normal text-ink-3 tabular-nums">{items.length}</span>
      </button>
      {open && <ul className="ml-[14px] border-l border-line-strong pl-1">
        {items.map(file => <li key={file.id}>{renderFile(file)}</li>)}
      </ul>}
    </section>
  })
}

const menuItem = 'flex h-8 cursor-pointer items-center gap-2 rounded-[7px] px-2 text-[12.5px] outline-none data-highlighted:bg-hover-2 data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:size-3.5'

export function TreeFile({ file, busy, onPreview, onRename, onReplace, onDelete, onRetry, canRetry, draft }: FileActions & { draft: DraftFiles; canRetry: boolean }) {
  const { attachments, setAttachments, disabled } = draft
  const attached = attachments.some(item => item.id === file.id)
  const full = !attached && attachments.length >= MAX_TURN_ATTACHMENTS
  const toggle = () => setAttachments(current => {
    if (current.some(item => item.id === file.id)) return current.filter(item => item.id !== file.id)
    if (current.length >= MAX_TURN_ATTACHMENTS) return current
    const { id, name, size, mimeType, revision } = file
    return [...current, { id, name, size, mimeType, revision }]
  })
  const ready = file.status === 'ready'
  const deleting = file.status === 'deleting'
  const processing = file.status === 'processing'
  const action = attached ? 'Remove from message' : 'Attach to message'
  const Icon = groupFor(file).icon
  const color = Icon === FileType2 ? 'text-ink-3'
    : Icon === FileImage ? 'text-violet-500'
    : Icon === FileSpreadsheet ? 'text-emerald-600'
    : fileExtension(file.name) === 'pdf' ? 'text-red-500' : 'text-accent-ink'
  return <>
    <div className={`group/file flex min-h-8 items-center rounded-[7px] pr-1 pl-2 focus-within:bg-hover-2 hover:bg-hover-2 has-[[aria-expanded=true]]:bg-hover-2 ${attached ? 'bg-accent-tint' : ''}`}>
      <button type="button" onClick={onPreview} disabled={!ready} title={`${file.name} · ${fileSize(file.size)}`}
        className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-[12.5px] text-ink outline-offset-1 focus-visible:outline-accent">
        {processing ? <Loader2 className="size-3.5 shrink-0 animate-spin text-ink-3" /> : <Icon className={`size-3.5 shrink-0 ${color}`} strokeWidth={1.8} />}
        <span className="truncate">{file.name}</span>
      </button>
      {ready && <Tooltip label={full ? `Up to ${MAX_TURN_ATTACHMENTS} files per message` : action}>
        <Button variant="ghost" size="icon-xs" aria-pressed={attached} aria-label={`${action}: ${file.name}`} disabled={disabled || full || busy}
          className={attached ? 'text-accent-ink' : 'text-ink-3 [@media(hover:hover)]:opacity-0 group-hover/file:opacity-100 group-focus-within/file:opacity-100'}
          onClick={toggle}>{attached ? <Check /> : <Paperclip />}</Button>
      </Tooltip>}
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <Button aria-label={`Manage ${file.name}`} variant="ghost" size="icon-xs" className="text-ink-3" disabled={busy}><Ellipsis /></Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={4} collisionPadding={12} className="app-root z-[60] w-52 rounded-xl border border-line bg-surface p-1 text-ink shadow-lg">
            <DropdownMenu.Label className="px-2 py-1 text-[11px] text-ink-3">{fileSize(file.size)} · {new Date(file.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</DropdownMenu.Label>
            {ready && <DropdownMenu.Item className={menuItem} disabled={disabled || full} onSelect={toggle}><Paperclip />{action}</DropdownMenu.Item>}
            {canRetry && <DropdownMenu.Item className={menuItem} onSelect={onRetry}><RefreshCw />Retry processing</DropdownMenu.Item>}
            {!deleting && file.hasOriginal && <DropdownMenu.Item asChild className={menuItem}><a href={`/api/artifacts/${file.id}`} download><Download />Download</a></DropdownMenu.Item>}
            {!deleting && <DropdownMenu.Item className={menuItem} onSelect={onRename}><Pencil />Rename</DropdownMenu.Item>}
            {!deleting && <DropdownMenu.Item className={menuItem} disabled={processing} onSelect={onReplace}><RefreshCw />Replace</DropdownMenu.Item>}
            <DropdownMenu.Separator className="mx-1 my-1 h-px bg-line" />
            <DropdownMenu.Item className={`${menuItem} text-red`} onSelect={onDelete}><Trash2 />{deleting ? 'Retry deletion' : 'Delete'}</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
    {(!ready || file.error) && <p className={`pb-1 pl-7 text-xs ${file.error ? 'artifact-error' : 'text-ink-3'}`}>{file.error || (processing ? 'Processing…' : deleting ? 'Deletion pending' : 'Upload pending')}</p>}
  </>
}
