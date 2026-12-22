'use client'

import { createContext, use, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Dialog } from 'radix-ui'
import { ConvexError } from 'convex/values'
import { X } from 'lucide-react'
import { Button } from '@/components/berthwise/ui/button'
import { ScrollArea } from '@/components/berthwise/ui/scroll-area'

export const errorText = (cause: unknown) =>
  cause instanceof ConvexError ? (cause.data as { message: string }).message : 'That didn’t work. Please try again.'

export const HeaderActionsContext = createContext<HTMLElement | null>(null)

/** Puts a page's buttons in the window's title bar. */
export function HeaderActions({ children }: { children: ReactNode }) {
  const bar = use(HeaderActionsContext)
  return bar && createPortal(children, bar)
}

export function SettingsPage({ children }: { children: ReactNode }) {
  return <ScrollArea className="h-full"><div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-5 pt-6 pb-12 sm:px-6">{children}</div></ScrollArea>
}

export function SettingsSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = useId()
  return <section aria-labelledby={id}>
    <div className="mb-2.5 flex items-center justify-between gap-4 px-1">
      <h3 id={id} className="text-[13px] font-medium text-ink">{title}</h3>
      {action}
    </div>
    {children}
  </section>
}

export function SettingsGroup({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-line rounded-xl bg-surface/60 shadow-hairline">{children}</ul>
}

export function SettingsRow({ title, description, children }: { title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return <li className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
    <div className="min-w-40 flex-1"><p className="text-[13px] font-medium break-words text-ink">{title}</p>{description && <p className="mt-0.5 text-[12px] leading-[18px] break-words text-ink-3">{description}</p>}</div>
    {children && <div className="flex shrink-0 items-center gap-1.5">{children}</div>}
  </li>
}

export function FormError({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="rounded-control bg-red-tint px-3 py-2 text-[12.5px] text-red">{children}</p> : null
}

/** Styles for a dropdown's list and its options, with the menus' quiet highlight. */
export const selectList = 'app-root p-1'
export const selectOption = 'text-[13px] outline-none! focus:bg-hover-2 focus:text-ink focus:**:text-ink!'

/** A small dialog over the settings window. */
export function Modal({ open, onOpenChange, title, description, children }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; children: ReactNode
}) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
      <Dialog.Content {...(description ? {} : { 'aria-describedby': undefined })}
        className="app-root fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-md flex-col overflow-y-auto rounded-[14px] bg-surface p-5 text-ink shadow-overlay outline-none duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.98] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98] motion-reduce:animate-none">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1"><Dialog.Title className="text-[14px] font-medium">{title}</Dialog.Title>{description && <Dialog.Description className="mt-1 text-[12.5px] leading-5 text-ink-2">{description}</Dialog.Description>}</div>
          <Dialog.Close asChild><Button variant="ghost" size="icon-xs" aria-label="Close"><X /></Button></Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
