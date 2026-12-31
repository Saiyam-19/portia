'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { TextMorph } from 'torph/react'
import { Button, Spinner, type ButtonVariant } from '@/components/berthwise/ui/button'
import { Collapse } from '@/components/berthwise/ui/motion'
import { cn } from '@/lib/utils'

/* The sign-in screens are one form whose parts change in place. Every change takes 100ms: the text
 * here, and the rest through .auth-form in globals.css. */

/** Letters two labels share slide to their new places. For one line only: it doesn't wrap. */
export function Morph({ children, as, className }: { children: string; as?: 'h1'; className?: string }) {
  return <TextMorph as={as} duration={100} ease="ease-out" className={className}>{children}</TextMorph>
}

/** The line or two under the title: cross-fades, while the height follows the new text. */
export function Lede({ children }: { children: string }) {
  const [shown, setShown] = useState(children)
  const [previous, setPrevious] = useState<string | null>(null)
  if (children !== shown) {
    setPrevious(shown)
    setShown(children)
  }
  const box = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const observer = new ResizeObserver(() => { box.current!.style.height = `${text.current!.offsetHeight}px` })
    observer.observe(text.current!)
    return () => observer.disconnect()
  }, [shown])
  return (
    <div ref={box} className="relative mt-1.5 text-[13px] leading-5 text-ink-3 transition-[height]">
      <p key={shown} ref={text} className={cn(previous && 'animate-[fade-in_100ms_ease-out]')}>{shown}</p>
      {previous && <p key={`${previous} (leaving)`} aria-hidden className="absolute inset-x-0 top-0 animate-[fade-in_100ms_ease-out_reverse_both]">{previous}</p>}
    </div>
  )
}

/** A part only some screens have. The padding is the gap above it, and room for focus rings, which would be clipped. A tooltip needs more, so it lifts the clipping. */
export function Part({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  return <Collapse open={open} className="-mx-1 px-1 has-[[role=tooltip]]:overflow-visible"><div className={cn('pt-3 pb-1', className)}>{children}</div></Collapse>
}

/** An error or a notice, which keeps its text while it closes. */
export function Message({ text, tone }: { text: string | null; tone: 'error' | 'notice' }) {
  const [shown, setShown] = useState(text)
  if (text && text !== shown) setShown(text)
  return (
    <div role={tone === 'error' ? 'alert' : 'status'}>
      <Part open={text !== null}>
        <p className={cn('rounded-control px-3 py-2 text-[13px]', tone === 'error' ? 'bg-red-tint text-red' : 'bg-hover-2 text-ink')}>{shown}</p>
      </Part>
    </div>
  )
}

export function SubmitButton({ label, loading, disabled, variant = 'primary' }: { label: string; loading: boolean; disabled?: boolean; variant?: ButtonVariant }) {
  return (
    <Button type="submit" variant={variant} size="lg" disabled={disabled || loading} aria-busy={loading || undefined} className="w-full gap-0">
      <span className={cn('flex overflow-hidden transition-[width,opacity]', loading ? 'w-5.5' : 'w-0 opacity-0')}><Spinner /></span>
      <Morph>{loading ? 'Please wait…' : label}</Morph>
    </Button>
  )
}

/** When a change of screen takes away the focused control, moves focus to the new screen's first one. */
export function KeepFocus({ screen }: { screen: string }) {
  const marker = useRef<HTMLSpanElement>(null)
  const last = useRef(screen)
  useEffect(() => {
    if (last.current === screen) return
    last.current = screen
    const active = document.activeElement
    if (active && active !== document.body && !active.matches(':disabled') && !active.closest('[inert]')) return
    marker.current?.closest('form')?.querySelector<HTMLElement>('input:enabled:not([readonly]), button[type="submit"]')?.focus({ preventScroll: true })
  }, [screen])
  return <span ref={marker} hidden />
}
