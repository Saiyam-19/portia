'use client'

import type { ReactNode } from 'react'
import { Dialog } from 'radix-ui'
import { X } from 'lucide-react'
import { Button } from '@/components/berthwise/ui/button'
import { ScrollArea } from '@/components/berthwise/ui/scroll-area'

/**
 * `toolbar` and `footer` stay put while `children` scroll. The dialog hangs from a fixed top edge, so
 * content that grows or shrinks (a list loading, a search narrowing) never moves its header.
 */
export function FileDialog({ open, onOpenChange, title, description, toolbar, footer, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; toolbar?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35 duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none" />
      <Dialog.Content className="app-root fixed top-[max(16px,12dvh)] left-1/2 z-50 flex max-h-[min(76dvh,calc(100dvh-32px))] w-[calc(100%-32px)] max-w-2xl -translate-x-1/2 flex-col overflow-hidden duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.98] motion-reduce:animate-none rounded-xl bg-surface p-4 text-ink shadow-raised focus:outline-none sm:p-5">
        <div className="mb-4 flex shrink-0 items-start gap-3">
          <div className="min-w-0 flex-1"><Dialog.Title className="text-[14px] font-semibold break-words">{title}</Dialog.Title><Dialog.Description className="mt-0.5 text-[12.5px] text-ink-3">{description}</Dialog.Description></div>
          <Dialog.Close asChild><Button variant="ghost" size="icon-xs" aria-label="Close dialog"><X /></Button></Dialog.Close>
        </div>
        {toolbar && <div className="mb-3 shrink-0">{toolbar}</div>}
        {/* Room for rows' focus rings, which the scroller would otherwise clip. */}
        <ScrollArea className="-mx-1" viewportClassName="px-1 py-0.5">{children}</ScrollArea>
        {footer && <div className="mt-4 shrink-0">{footer}</div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
