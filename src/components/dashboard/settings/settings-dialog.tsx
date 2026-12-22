'use client'

import { lazy, Suspense, useRef, useState, type ComponentType, type LazyExoticComponent } from 'react'
import { Dialog } from 'radix-ui'
import { ChevronRight, X } from 'lucide-react'
import { Button, Spinner, Tooltip } from '@/components/berthwise/ui/button'
import { GlideMenu } from '@/components/berthwise/ui/popover'
import type { Permission } from '@/lib/permissions'
import { closeSettings, showSection, type allowedSections, type SectionId } from './navigation'
import { HeaderActionsContext } from './parts'

const PAGES: Record<SectionId, LazyExoticComponent<ComponentType<{ permissions: readonly Permission[] }>>> = {
  site: lazy(() => import('./site')),
  sources: lazy(() => import('./sources')),
  access: lazy(() => import('./access')),
}

type Sections = ReturnType<typeof allowedSections>

/** Laid out like T3 Code's settings: a large window with a menu on the left. */
export default function SettingsDialog({ open, sections, section, permissions }: {
  open: boolean; sections: Sections; section: Sections[number]; permissions: readonly Permission[]
}) {
  const content = useRef<HTMLDivElement>(null)
  const [actions, setActions] = useState<HTMLDivElement | null>(null)
  const Page = PAGES[section.id]

  return <Dialog.Root open={open} onOpenChange={next => { if (!next) closeSettings() }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35 duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
      <Dialog.Content ref={content} aria-describedby={undefined}
        // Focus the window rather than its first control, which would open a phone's keyboard.
        onOpenAutoFocus={event => { event.preventDefault(); content.current?.focus() }}
        className="app-root fixed inset-0 z-50 m-auto flex flex-col overflow-hidden bg-page text-ink outline-none duration-150 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.985] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.985] motion-reduce:animate-none sm:inset-6 sm:max-h-[64rem] sm:max-w-[96rem] sm:rounded-2xl sm:shadow-overlay lg:inset-10">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line ps-5 pe-2">
          <Dialog.Title className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
            <span className="text-ink-3">Settings</span>
            <ChevronRight aria-hidden className="size-3.5 shrink-0 text-ink-3" />
            <span className="truncate font-medium">{section.label}</span>
          </Dialog.Title>
          <div ref={setActions} className="flex items-center gap-1.5" />
          <Tooltip label="Close" kbd={['esc']} side="bottom" align="end">
            <Dialog.Close asChild><Button variant="ghost" size="icon-sm" aria-label="Close settings"><X /></Button></Dialog.Close>
          </Tooltip>
        </header>
        <div className="flex min-h-0 flex-1">
          <Nav sections={sections} current={section.id} />
          <div className="relative min-w-0 flex-1">
            <HeaderActionsContext value={actions}>
              <Suspense fallback={<div role="status" aria-label="Loading" className="grid h-full place-items-center text-ink-3"><Spinner className="size-4" /></div>}>
                <Page key={section.id} permissions={permissions} />
              </Suspense>
            </HeaderActionsContext>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

function Nav({ sections, current }: { sections: Sections; current: SectionId }) {
  // Below md the menu is a strip of icons.
  return <nav aria-label="Settings sections" className="w-14 shrink-0 border-e border-line bg-sidebar p-2 md:w-60">
    <GlideMenu highlightClassName="inset-x-0 rounded-[8px] bg-hover-2/70">
      <ul className="flex flex-col gap-0.5">
        {sections.map(section => <li key={section.id} data-menu-row className="relative z-10">
          <button type="button" onClick={() => showSection(section.id)} aria-current={section.id === current ? 'page' : undefined} title={section.label}
            className="flex h-8 w-full items-center justify-center gap-2 rounded-[8px] text-[13px] text-ink-2 transition-colors duration-150 hover:text-ink aria-[current]:bg-hover-2 aria-[current]:font-medium aria-[current]:text-ink md:justify-start md:px-2">
            <section.icon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            <span className="sr-only truncate md:not-sr-only">{section.label}</span>
          </button>
        </li>)}
      </ul>
    </GlideMenu>
  </nav>
}
