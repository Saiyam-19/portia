'use client'

import { useEffect, useRef, type ComponentProps, type RefObject } from 'react'
import { cn } from '@/lib/utils'

const MIN = 28 // px, shortest the thumb gets on long content
const IDLE = 900 // ms after the last scroll before it fades

/**
 * A vertical scroller whose bar floats over the content instead of taking a gutter, so nothing
 * reflows when it appears. `className` lays out the frame; `viewportClassName` and the rest of
 * the props (onScroll, drag handlers…) go to the element that actually scrolls.
 */
export function ScrollArea({ className, viewportClassName, viewportRef, children, ...props }: Omit<ComponentProps<'div'>, 'ref'> & { viewportClassName?: string; viewportRef?: RefObject<HTMLDivElement | null> }) {
  const ownViewport = useRef<HTMLDivElement>(null)
  const viewport = viewportRef ?? ownViewport
  const thumb = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const view = viewport.current!
    const bar = thumb.current!
    let room = 0 // px the thumb can travel
    let max = 0 // px the content can scroll
    let timer = 0
    let drag: { y: number; top: number } | null = null

    const paint = () => { bar.style.transform = `translate3d(0,${max ? (view.scrollTop / max) * room : 0}px,0)` }
    const measure = () => {
      const h = view.clientHeight
      max = view.scrollHeight - h
      const size = max > 0 ? Math.max(MIN, (h * h) / view.scrollHeight) : 0
      room = h - size
      bar.style.height = `${size}px`
      bar.hidden = !size
      paint()
    }
    const show = () => {
      bar.classList.add('is-on')
      clearTimeout(timer)
      timer = window.setTimeout(() => !drag && bar.classList.remove('is-on'), IDLE)
    }
    const onScroll = () => { measure(); show() }

    const down = (e: PointerEvent) => {
      e.preventDefault()
      bar.setPointerCapture(e.pointerId)
      drag = { y: e.clientY, top: view.scrollTop }
      bar.classList.add('is-drag')
    }
    const move = (e: PointerEvent) => { if (drag && room) view.scrollTop = drag.top + ((e.clientY - drag.y) / room) * max }
    const up = () => { drag = null; bar.classList.remove('is-drag'); show() }

    // Content grows (streamed replies, loaded pages) without scrolling, so watch its size too.
    const ro = new ResizeObserver(measure)
    const watch = () => { ro.disconnect(); ro.observe(view); for (const child of view.children) ro.observe(child) }
    const mo = new MutationObserver(watch)
    mo.observe(view, { childList: true })
    watch()
    view.addEventListener('scroll', onScroll, { passive: true })
    bar.addEventListener('pointerdown', down)
    bar.addEventListener('pointermove', move)
    bar.addEventListener('pointerup', up)
    bar.addEventListener('pointercancel', up)

    return () => {
      clearTimeout(timer)
      ro.disconnect()
      mo.disconnect()
      view.removeEventListener('scroll', onScroll)
    }
  }, [viewport])

  return (
    <div className={cn('relative flex min-h-0 flex-col', className)}>
      <div ref={viewport} className={cn('scroll-none min-h-0 flex-1 overflow-y-auto', viewportClassName)} {...props}>{children}</div>
      <div ref={thumb} className="scroll-thumb" aria-hidden="true" hidden />
    </div>
  )
}
