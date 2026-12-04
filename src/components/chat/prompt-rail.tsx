'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button, Tooltip } from '@/components/berthwise/ui/button'
import { cn } from '@/lib/utils'

export type RailItem = { id: string; text: string; reply: string }

const SPACING = 8 // px between ticks
const TARGET_OFFSET = 24 // px a jumped-to prompt lands below the top
const PERSISTENT_GUTTER = 48 // px of gutter at which the rail stays on screen

const tickWidth = (distance: number | null) =>
  distance === 0 ? 'scale-x-100' : distance === 1 ? 'scale-x-[0.667]' : distance === 2 ? 'scale-x-[0.417]' : 'scale-x-[0.333]'

/**
 * T3 Code's prompt minimap: one tick per prompt in the left gutter. Ticks of the turns
 * on screen brighten, hovering fans the nearby ticks out and previews the prompt with
 * the start of its answer, and a click jumps to it.
 */
export function PromptRail({ viewport, items, onNavigate }: { viewport: RefObject<HTMLDivElement | null>; items: RailItem[]; onNavigate: () => void }) {
  const strip = useRef<HTMLDivElement>(null)
  const ticks = useRef(new Map<string, HTMLSpanElement>())
  const [gutter, setGutter] = useState(0)
  const [current, setCurrent] = useState(0)
  const [atEnd, setAtEnd] = useState(true)
  const [active, setActive] = useState<number | null>(null)
  const n = items.length

  const rows = useCallback(() => {
    const view = viewport.current
    if (!view) return []
    const top = view.getBoundingClientRect().top
    return items.map(item => {
      const row = view.querySelector<HTMLElement>(`[data-prompt-id="${CSS.escape(item.id)}"]`)
      return row ? row.getBoundingClientRect().top - top : null
    })
  }, [items, viewport])

  // Which turns are on screen and which prompt is being read, written as the list scrolls.
  useEffect(() => {
    const view = viewport.current
    if (!view) return
    let frame = 0
    const refresh = () => {
      frame = 0
      const tops = rows()
      const height = view.clientHeight
      const contentBottom = view.scrollHeight - view.scrollTop
      let reading = 0
      tops.forEach((top, index) => {
        if (top === null) return
        const end = tops.slice(index + 1).find(next => next !== null) ?? contentBottom
        ticks.current.get(items[index]!.id)?.setAttribute('data-in-view', String(top < height && end > 0))
        if (top < TARGET_OFFSET + 1) reading = index
      })
      const firstBelow = tops.findIndex(top => top !== null && top >= TARGET_OFFSET + 1 && top <= height)
      setCurrent(firstBelow >= 0 ? firstBelow : reading)
      setAtEnd(view.scrollHeight - view.scrollTop - view.clientHeight <= 1)
      const lane = view.querySelector<HTMLElement>('[data-timeline-root]')
      if (lane) setGutter(lane.getBoundingClientRect().left - view.getBoundingClientRect().left + parseFloat(getComputedStyle(lane).paddingLeft))
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(refresh) }
    schedule()
    view.addEventListener('scroll', schedule, { passive: true })
    const observer = new ResizeObserver(schedule)
    observer.observe(view)
    if (view.firstElementChild) observer.observe(view.firstElementChild)
    return () => { cancelAnimationFrame(frame); view.removeEventListener('scroll', schedule); observer.disconnect() }
  }, [items, rows, viewport])

  const jump = (index: number) => {
    const view = viewport.current
    const top = rows()[index]
    if (!view || top === null || top === undefined) return
    onNavigate()
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    view.scrollTo({ top: view.scrollTop + top - TARGET_OFFSET, behavior: smooth ? 'smooth' : 'auto' })
  }

  if (n < 2) return null

  const persistent = gutter >= PERSISTENT_GUTTER
  const hit = gutter < 46 ? { left: 0, width: Math.min(8, gutter) } : { left: 32, width: Math.min(40, gutter - 32) }
  const topPercent = (index: number) => (Math.min(Math.max(index, 0), n - 1) / (n - 1)) * 100
  const indexAt = (y: number) => {
    const box = strip.current!.getBoundingClientRect()
    return Math.round(Math.min(Math.max((y - box.top) / box.height, 0), 1) * (n - 1))
  }
  const activeItem = active === null ? undefined : items[active]
  const navigable = hit.width >= 14

  return (
    <div className={cn('group/rail pointer-events-none absolute inset-y-0 left-0 z-20 w-18', persistent ? 'opacity-100' : 'hidden opacity-0 transition-opacity duration-150 hover:opacity-100 focus-within:opacity-100 [@media(pointer:fine)]:block')}>
      <div
        ref={strip}
        className={cn('absolute top-1/2 -translate-y-1/2', hit.width > 0 ? 'pointer-events-auto' : 'pointer-events-none')}
        style={{ height: `min(${Math.max(1, (n - 1) * SPACING)}px, max(4rem, calc(100% - 14.75rem)))`, left: hit.left, width: hit.width }}
        onWheel={event => {
          const view = viewport.current
          if (!view || event.ctrlKey) return
          view.scrollBy({ top: event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.clientHeight : 1) })
        }}
      >
        {navigable && (
          <div className="absolute bottom-[calc(100%+6px)] left-1 z-10 -translate-x-1/2 opacity-0 transition-opacity duration-150 group-hover/rail:opacity-100 focus-within:opacity-100">
            <Tooltip label="Previous turn" side="right"><Button variant="ghost" size="icon-xs" aria-label="Previous turn" disabled={current <= 0} onClick={() => jump(current - 1)}><ChevronUp /></Button></Tooltip>
          </div>
        )}
        <button
          type="button"
          aria-label={`Jump to message: ${activeItem?.text ?? items[current]?.text ?? 'User message'}`}
          className="absolute inset-y-0 left-0 w-full cursor-pointer bg-transparent before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-inset"
          onMouseDown={event => event.preventDefault()}
          onMouseMove={event => setActive(indexAt(event.clientY))}
          onMouseLeave={() => setActive(null)}
          onFocus={() => setActive(current)}
          onBlur={() => setActive(null)}
          onClick={event => {
            jump(event.detail ? indexAt(event.clientY) : active ?? current)
            event.currentTarget.blur()
          }}
          onKeyDown={event => {
            const moves: Record<string, number> = { ArrowUp: (active ?? current) - 1, ArrowDown: (active ?? current) + 1, Home: 0, End: n - 1 }
            if (event.key in moves) {
              event.preventDefault()
              setActive(Math.min(Math.max(moves[event.key]!, 0), n - 1))
            }
          }}
        >
          {items.map((item, index) => (
            <span
              key={item.id}
              ref={node => { if (node) ticks.current.set(item.id, node); else ticks.current.delete(item.id) }}
              aria-hidden="true"
              data-in-view="false"
              style={{ top: `${topPercent(index)}%` }}
              className={cn(
                'pointer-events-none absolute left-0 h-0.5 w-6 origin-left -translate-y-1/2 rounded-full transition-transform duration-150',
                "after:absolute after:inset-0 after:rounded-full after:bg-ink/55 after:opacity-0 after:transition-opacity after:duration-150 after:content-[''] data-[in-view=true]:after:opacity-100",
                active === index ? 'bg-ink-3/60' : 'bg-ink-3/25',
                tickWidth(active === null ? null : Math.abs(index - active)),
              )}
            />
          ))}
          {activeItem && (
            <span className="pointer-events-none absolute left-8 w-80 -translate-y-1/2" style={{ top: `${topPercent(active!)}%` }}>
              <span className="glass-card block rounded-xl p-3 text-left">
                <span className="block truncate text-[13px] leading-5 font-medium text-ink">{activeItem.text}</span>
                {activeItem.reply && <span className="mt-1 line-clamp-3 text-[13px] leading-5 text-ink-3">{activeItem.reply}</span>}
              </span>
            </span>
          )}
        </button>
        {navigable && (
          <div className="absolute top-[calc(100%+6px)] left-1 z-10 -translate-x-1/2 opacity-0 transition-opacity duration-150 group-hover/rail:opacity-100 focus-within:opacity-100">
            <Tooltip label="Next turn" side="right"><Button variant="ghost" size="icon-xs" aria-label="Next turn" disabled={current >= n - 1 || atEnd} onClick={() => jump(current + 1)}><ChevronDown /></Button></Tooltip>
          </div>
        )}
      </div>
    </div>
  )
}
