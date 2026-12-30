'use client'

import { createContext, useContext, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PanelRight } from 'lucide-react'
import ArtifactsView from '@/components/artifacts/artifacts-view'
import type { DraftFiles } from '@/components/artifacts/file-tree'
import { Button, Tooltip } from '@/components/berthwise/ui/button'
import { useSidebar } from '@/components/ui/sidebar'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import WorkspaceHeader from './workspace-header'

const MIN = 260
const DEFAULT = 312
/** The drawer can take all the room but this, which the conversation keeps. */
const CHAT_MIN = 360

const Panel = createContext<{
  open: boolean
  setOpen: (value: boolean) => void
  width: number
  setWidth: (width: number) => void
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
  return <Panel.Provider value={{ open: isMobile ? mobile : desktop, setOpen, width, setWidth }}>{children}</Panel.Provider>
}

export default function ChatWorkspace({ title, children, ...draft }: DraftFiles & {
  title: string
  children: ReactNode
}) {
  const { open, setOpen, width, setWidth } = useContext(Panel)!
  const { isMobile } = useSidebar()
  const row = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  // Only assistive technology reads it, so it is measured when the handle gets focus.
  const [max, setMax] = useState(DEFAULT)
  // The files stay until the drawer has finished closing over them.
  const [present, setPresent] = useState(open)
  if (open && !present) setPresent(true)

  const room = () => Math.max(MIN, row.current!.clientWidth - CHAT_MIN)
  const resize = (value: number) => setWidth(Math.round(Math.min(room(), Math.max(MIN, value))))
  const files = <ArtifactsView panel={{ ...draft, close: () => setOpen(false) }} />
  return (
    <div ref={row} className="@container flex h-full min-w-0">
      <div className="relative flex min-w-0 flex-1 flex-col">
        <WorkspaceHeader title={title} actions={<>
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
          <SheetContent side="right" showCloseButton={false} className="app-root gap-0 bg-sidebar p-0 text-ink duration-100 data-[side=right]:w-[min(360px,92vw)]">
            <SheetTitle className="sr-only">Files</SheetTitle>
            <SheetDescription className="sr-only">Manage uploads and attach files to this message.</SheetDescription>
            {files}
          </SheetContent>
        </Sheet>
      ) : (
        <aside aria-label="Files" inert={!open}
          className={cn('relative hidden shrink-0 bg-sidebar ease-out lg:block', open ? 'w-(--files-width)' : 'w-0', !dragging && 'transition-[width] duration-100')}
          style={{ '--files-width': `min(${width}px, 100cqw - ${CHAT_MIN}px)` } as CSSProperties}
          onTransitionEnd={event => { if (event.target === event.currentTarget && !open) setPresent(false) }}>
          {present && <>
            <div role="separator" aria-label="Resize files" aria-orientation="vertical" aria-valuenow={Math.min(width, max)} aria-valuemin={MIN} aria-valuemax={max}
              tabIndex={0} className="absolute inset-y-0 -left-1 z-10 w-2 touch-none cursor-col-resize select-none outline-none! after:absolute after:inset-y-0 after:left-[3px] after:w-0.5 hover:after:bg-accent/60 focus-visible:after:bg-accent active:after:bg-accent"
              onFocus={() => setMax(room())}
              onDoubleClick={() => resize(DEFAULT)}
              onKeyDown={event => {
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault()
                  resize(Math.min(width, room()) + (event.key === 'ArrowLeft' ? 16 : -16))
                }
              }}
              onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); setDragging(true) }}
              onLostPointerCapture={() => setDragging(false)}
              onPointerMove={event => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) resize(row.current!.getBoundingClientRect().right - event.clientX)
              }} />
            {/* At its full width throughout, so the drawer slides over it without reflowing it. */}
            <div className="h-full overflow-clip"><div className="h-full w-(--files-width) border-l border-line">{files}</div></div>
          </>}
        </aside>
      )}
    </div>
  )
}
