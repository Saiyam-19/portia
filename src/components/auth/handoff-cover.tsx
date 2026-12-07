'use client'

import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { LogoMark } from '@/components/landing/Logo'
import { HANDOFF_FILL, HANDOFF_KEY } from '@/lib/handoff'

/** Never hold the page hostage: lift by then even if an image is still on its way. */
const MAX_WAIT = 4000

/** Runs before first paint: puts the page under the cover only when the landing page handed over. */
export const HANDOFF_SCRIPT = `try{if(sessionStorage.getItem('${HANDOFF_KEY}')){sessionStorage.removeItem('${HANDOFF_KEY}');document.documentElement.classList.add('is-handoff')}}catch(e){}`

const loaded = () =>
  new Promise<void>((resolve) => {
    if (document.readyState === 'complete') resolve()
    else window.addEventListener('load', () => resolve(), { once: true })
  })

/**
 * The landing loader's second half: the page opens under the cover the landing page slid up, the
 * emblem finishes filling once fonts and images are in, then the cover lifts to reveal the page.
 */
export function HandoffCover() {
  const root = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const el = root.current
    const html = document.documentElement
    if (!el || !html.classList.contains('is-handoff')) return setGone(true)

    const fill = { p: HANDOFF_FILL }
    const draw = () => el.style.setProperty('--p', fill.p.toFixed(4))
    draw()
    const ready = Promise.race([
      Promise.all([document.fonts.ready, loaded()]),
      new Promise((resolve) => window.setTimeout(resolve, MAX_WAIT)),
    ])
    let tl: gsap.core.Timeline | undefined
    let cancelled = false
    void ready.then(() => {
      if (cancelled) return
      tl = gsap
        // The cover's styles hang off .is-handoff, so the class goes only once it is out of view.
        .timeline({ onComplete: () => { html.classList.remove('is-handoff'); setGone(true) } })
        .to(fill, { p: 1, duration: 0.5, ease: 'sine.out', onUpdate: draw })
        .to(el, { yPercent: -100, duration: 1, ease: 'expo.inOut' })
        .to(el.firstElementChild, { y: -40, opacity: 0, duration: 0.5, ease: 'power2.in' }, '<')
    })
    return () => {
      cancelled = true
      tl?.kill()
    }
  }, [])

  if (gone) return null
  return (
    <div ref={root} className="handoff-cover" aria-hidden="true">
      <div className="handoff-mark">
        <LogoMark className="handoff-ghost" />
        <LogoMark className="handoff-fill" />
      </div>
    </div>
  )
}
