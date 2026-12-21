'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import { PanelRight } from 'lucide-react'
import ArtifactsView from '@/components/artifacts/artifacts-view'
import type { DraftFiles } from '@/components/artifacts/file-tree'
import { Button, Tooltip } from '@/components/berthwise/ui/button'
import { useSidebar } from '@/components/ui/sidebar'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import WorkspaceHeader from './workspace-header'

const MIN = 260
const MAX = 460
const DEFAULT = 312

const Panel = createContext<{
  open: boolean
  setOpen: (value: boolean) => void
  width: number
  resize: (width: number) => void
} | null>(null)

// Keep panel preferences across chats. Draft attachments stay with each composer.
export function FilesProvider({ defaultOpen, children }: { defaultOpen: boolean; children: ReactNode }) {
  const [desktop, setDesktop] = useState(defaultOpen)
  const [mobile, setMobile] = useState(false)
  const [width, setWidth] = useState(DEFAULT)
  const { isMobile } = useSidebar()
  const setOpen = (value: boolean) => {
    if (isMobile) return setMobile(value)
    setDesktop(value)
    document.cookie = `files_open=${value}; Path=/dashboard; Max-Age=2592000; SameSite=Lax`
  }
  const resize = (value: number) => setWidth(Math.round(Math.min(MAX, Math.max(MIN, value))))
  return <Panel.Provider value={{ open: isMobile ? mobile : desktop, setOpen, width, resize }}>{children}</Panel.Provider>
}

export default function ChatWorkspace({ title, actions, children, ...draft }: DraftFiles & {
  title: string
  actions?: ReactNode
  children: ReactNode
}) {
  const { open, setOpen, width, resize } = useContext(Panel)!
  const { isMobile } = useSidebar()
  const files = <ArtifactsView panel={{ ...draft, close: () => setOpen(false) }} />
  return (
    <div className="flex h-full min-w-0">
      <div className="relative flex min-w-0 flex-1 flex-col">
        <WorkspaceHeader title={title} actions={<>
          {actions}
          {!open && <Tooltip label="Open files" side="bottom" align="end">
            <Button variant="ghost" size="sm" aria-label="Open files" onClick={() => setOpen(true)} className="gap-1.5 px-2">
              <PanelRight strokeWidth={1.8} className="size-4!" /><span className="hidden sm:inline">Files</span>
            </Button>
          </Tooltip>}
        </>} />
        {children}
      </div>
      {isMobile ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="right" showCloseButton={false} className="app-root gap-0 bg-sidebar p-0 text-ink data-[side=right]:w-[min(360px,92vw)]">
            <SheetTitle className="sr-only">Files</SheetTitle>
            <SheetDescription className="sr-only">Manage uploads and attach files to this message.</SheetDescription>
            {files}
          </SheetContent>
        </Sheet>
      ) : open && (
        <aside aria-label="Files" className="relative hidden max-w-[40%] shrink-0 border-l border-line bg-sidebar lg:block" style={{ width }}>
          <div role="separator" aria-label="Resize files" aria-orientation="vertical" aria-valuenow={width} aria-valuemin={MIN} aria-valuemax={MAX}
            tabIndex={0} className="absolute inset-y-0 -left-1 z-10 w-2 touch-none cursor-col-resize select-none outline-none after:absolute after:inset-y-0 after:left-[3px] after:w-0.5 hover:after:bg-accent/60 focus-visible:after:bg-accent active:after:bg-accent"
            onDoubleClick={() => resize(DEFAULT)}
            onKeyDown={event => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault()
                resize(event.currentTarget.parentElement!.getBoundingClientRect().width + (event.key === 'ArrowLeft' ? 16 : -16))
              }
            }}
            onPointerDown={event => { event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId) }}
            onPointerMove={event => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) resize(event.currentTarget.parentElement!.getBoundingClientRect().right - event.clientX)
            }} />
          {files}
        </aside>
      )}
    </div>
  )
}
