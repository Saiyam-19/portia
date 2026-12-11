"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HANDOFF_FILL, HANDOFF_KEY } from "@/lib/handoff";
import { track } from "@/lib/analytics";
import { gsap, prefersReducedMotion } from "@/lib/landing/motion";
import { LogoMark } from "./Logo";
import { getLenis } from "./SmoothScroll";

/** App routes the landing page opens; links to them get the cover instead of a bare page load. */
const APP_LINK = 'a[href^="/login"], a[href^="/dashboard"]';

let open = (href: string) => window.location.assign(href);

/** Opens the app behind the loader cover (falls back to a plain page load before it mounts). */
export const goToApp = (href: string) => open(href);

/**
 * The first-load loader, played in reverse: it slides up over the page, the emblem starts filling,
 * and the app is opened underneath. The app picks the cover up (see HandoffCover) and lifts it.
 */
export function Handoff() {
  const root = useRef<HTMLDivElement>(null);
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    open = (next) => (prefersReducedMotion() ? window.location.assign(next) : setHref(next));
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest<HTMLAnchorElement>(APP_LINK);
      if (!link || (link.target && link.target !== "_self")) return;
      e.preventDefault();
      track("landing_cta_clicked", { destination: link.pathname + link.search });
      open(link.href);
    };
    // Back from the app restores this page from the bfcache with the cover still down.
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setHref(null);
      getLenis()?.start();
    };
    document.addEventListener("click", onClick);
    window.addEventListener("pageshow", onShow);
    return () => {
      open = (next) => window.location.assign(next);
      document.removeEventListener("click", onClick);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!href || !el) return;
    getLenis()?.stop();
    try {
      sessionStorage.setItem(HANDOFF_KEY, "1");
    } catch {
      /* storage blocked: the app just opens without the cover */
    }
    // Warm the next document while the cover slides.
    const hint = Object.assign(document.createElement("link"), { rel: "prefetch", href });
    document.head.append(hint);

    const fill = { p: 0 };
    const ctx = gsap.context(() => {
      gsap
        .timeline({ onComplete: () => window.location.assign(href) })
        .fromTo(el, { yPercent: 100 }, { yPercent: 0, duration: 0.9, ease: "expo.inOut" })
        .fromTo(".loader-mark", { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: "power2.out" }, 0.4)
        .to(fill, { p: HANDOFF_FILL, duration: 0.6, ease: "sine.out", onUpdate: () => el.style.setProperty("--p", fill.p.toFixed(4)) }, 0.5);
    }, el);
    return () => {
      ctx.revert();
      hint.remove();
    };
  }, [href]);

  if (!href) return null;
  return (
    <div ref={root} className="loader loader-handoff" aria-hidden="true">
      <div className="loader-mark">
        <LogoMark className="loader-ghost" />
        <LogoMark className="loader-fill" />
      </div>
    </div>
  );
}
