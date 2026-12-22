'use client'

import { useEffect, useRef, useState } from 'react'
import { Monitor, Smartphone } from 'lucide-react'
import { Button, Spinner, Tooltip } from '@/components/berthwise/ui/button'
import type { SiteContent } from '@/lib/site/content'
import { PREVIEW_PATH, type FromPreview, type ToPreview } from '@/lib/site/preview'
import type { SitePart } from '@/lib/site/sections'

/** The screens the page is drawn at, then scaled to fit. Desktop is wide enough for its pinned scenes. */
const SCREENS = {
  desktop: { label: 'Desktop', icon: Monitor, width: 1280, minHeight: 720, maxHeight: 960 },
  phone: { label: 'Phone', icon: Smartphone, width: 390, minHeight: 844, maxHeight: 844 },
} as const
type Screen = keyof typeof SCREENS

/** The real landing page in a frame, showing the draft as it is typed and following the part being edited. */
export function SitePreview({ content, part }: { content: SiteContent; part: SitePart }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const [loads, setLoads] = useState(0)
  const [screen, setScreen] = useState<Screen>('desktop')
  const [room, setRoom] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const receive = (event: MessageEvent<FromPreview>) => {
      if (event.origin === window.location.origin && event.source === frame.current?.contentWindow && event.data === 'site-preview-ready') setLoads(count => count + 1)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])

  useEffect(() => {
    if (!loads) return
    // A changed section is laid out afresh, so wait for a pause in the typing.
    const timer = setTimeout(() => frame.current?.contentWindow?.postMessage({ type: 'site-preview', content, part } satisfies ToPreview, window.location.origin), 200)
    return () => clearTimeout(timer)
  }, [loads, content, part])

  useEffect(() => {
    if (!area.current) return
    const observer = new ResizeObserver(([entry]) => { if (entry) setRoom({ width: entry.contentRect.width, height: entry.contentRect.height }) })
    observer.observe(area.current)
    return () => observer.disconnect()
  }, [])

  const { width, minHeight, maxHeight } = SCREENS[screen]
  const scale = Math.min(1, room.width / width, room.height / minHeight)
  const height = Math.min(maxHeight, Math.max(minHeight, room.height / (scale || 1)))

  return <div className="flex h-full flex-col gap-3 bg-canvas p-3">
    <div className="flex items-center justify-between">
      <p className="ps-1 text-[12.5px] text-ink-3">Draft preview</p>
      <div role="group" aria-label="Screen size" className="flex gap-0.5">{(Object.keys(SCREENS) as Screen[]).map(id => {
        const { label, icon: Icon } = SCREENS[id]
        return <Tooltip key={id} label={label} side="bottom" align="end"><Button variant="ghost" size="icon-sm" aria-label={label} aria-pressed={screen === id} className="aria-pressed:bg-hover-2 aria-pressed:text-ink" onClick={() => setScreen(id)}><Icon /></Button></Tooltip>
      })}</div>
    </div>
    <div ref={area} className="relative min-h-0 flex-1">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 overflow-hidden rounded-xl bg-surface shadow-card" style={{ width: width * scale, height: height * scale }}>
        <iframe ref={frame} src={PREVIEW_PATH} title="Landing page preview" className="origin-top-left border-0" style={{ width, height, transform: `scale(${scale})` }} />
        {!loads && <div role="status" aria-label="Loading preview" className="absolute inset-0 grid place-items-center bg-surface text-ink-3"><Spinner className="size-4" /></div>}
      </div>
    </div>
  </div>
}
