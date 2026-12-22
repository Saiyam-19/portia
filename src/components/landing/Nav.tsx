"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { booted } from "@/lib/landing/boot";
import { goToHash } from "@/lib/landing/anchors";
import { DURATION, EASE, gsap, isTouch, prefersReducedMotion } from "@/lib/landing/motion";
import type { SiteContent } from "@/lib/site/content";
import { LogoMark } from "./Logo";
import { getLenis } from "./SmoothScroll";

type Item = { label: string; href: string; tone?: "accent" };

// Same-page anchors among the links are routed through Lenis by lib/anchors; the actions open the app.
const actions = (content: SiteContent["nav"]): Item[] => [
  { label: content.login, href: "/login" },
  { label: content.signup, href: "/login?tab=signup", tone: "accent" },
];

/** Shared scroll state: Lassie collapses the wordmark past 400px going down, expands going up or above 360px
 * (or when the main nav is hovered or focused, until the next scroll down). */
function useCollapsed() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const up = y < last;
      last = y;
      if (up || y <= 360) setCollapsed(false);
      else if (y >= 400) setCollapsed(true);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return [collapsed, setCollapsed] as const;
}

function Wordmark({ wordRef }: { wordRef?: React.Ref<HTMLSpanElement> }) {
  return (
    <span className="nav-wordmark" aria-label="Berthwise">
      <LogoMark className="nav-mark" aria-hidden="true" />
      <span ref={wordRef} aria-hidden="true" className="nav-wordmark-rest">
        <span>Berthwise</span>
      </span>
    </span>
  );
}

/**
 * Lassie's desktop pill group: each idle item sits on its own white tile; once the group
 * is hovered the tiles drop away and a single highlight slides between items.
 * The first item entered snaps the highlight into place; later moves glide (expo.out, 0.3s).
 * The highlight chases the item's live box every frame rather than tweening to where it was, so it
 * stays on an item that moves under it (the wordmark widening as the group is hovered).
 */
function PillGroup({ items, logo, collapsed, expand, className }: { items: Item[]; logo?: boolean; collapsed?: boolean; expand?: () => void; className: string }) {
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const current = useRef<HTMLElement | null>(null);
  // The pill's box, and the box its item had last frame: the item's own motion is carried 1:1, only
  // the gap left by switching items glides.
  const box = useRef<{ x: number; w: number; el: HTMLElement; ix: number; iw: number; out: string } | null>(null);

  // expo.out toward a fixed target is exponential decay: 1 - 2^(-10t/0.3s) ⇒ τ = 0.3s / (10 ln 2).
  // Stable across renders so the ticker can remove the same function it was given.
  const [tick] = useState(() => (_t: number, dt: number) => {
    const p = pill.current, el = current.current;
    if (!p || !el) return;
    const x = el.offsetLeft, w = el.offsetWidth;
    const b = (box.current ??= { x, w, el, ix: x, iw: w, out: "" });
    if (b.el === el) {
      b.x += x - b.ix;
      b.w += w - b.iw;
    }
    Object.assign(b, { el, ix: x, iw: w });
    if (Math.abs(x - b.x) + Math.abs(w - b.w) < 0.1) {
      b.x = x;
      b.w = w;
    } else {
      const k = 1 - Math.exp(-dt / ((DURATION.fast * 1000) / (10 * Math.LN2)));
      b.x += (x - b.x) * k;
      b.w += (w - b.w) * k;
    }
    const out = `${b.x.toFixed(2)},${b.w.toFixed(2)}`;
    if (out === b.out) return;
    b.out = out;
    p.style.transform = `translate3d(${b.x.toFixed(2)}px,0,0)`;
    p.style.width = `${b.w.toFixed(2)}px`;
  });
  // The last item entered gets its tile back without the fade (Lassie's lastFill), and the pill hides a
  // tick later, once the idle tiles are painted: the highlighted item swaps pill for tile with no dip.
  const fill = useRef<HTMLElement | null>(null);
  const idle = useCallback(() => {
    gsap.ticker.remove(tick);
    current.current = box.current = null;
    setTimeout(() => {
      if (!current.current && pill.current) pill.current.style.width = "0px";
    });
  }, [tick]);
  useEffect(() => idle, [idle]);

  // Wordmark collapses to its mark while scrolling down, the mark drawing in 2.5px a side so the
  // collapsed tile is square (Lassie's Nav: marginLeft/Right -2.5).
  useEffect(() => {
    const w = word.current;
    const mark = nav.current?.querySelector(".nav-mark");
    if (!logo || !w) return;
    const tween = { duration: DURATION.medium, ease: EASE };
    gsap.to(w, { width: collapsed ? 0 : w.scrollWidth, ...tween });
    if (mark) gsap.to(mark, { marginLeft: collapsed ? -2.5 : 0, marginRight: collapsed ? -2.5 : 0, ...tween });
  }, [collapsed, logo]);

  const enter = (e: React.SyntheticEvent<HTMLAnchorElement>) => {
    if (isTouch()) return;
    const el = e.currentTarget;
    if (!current.current) gsap.ticker.add(tick);
    current.current = el;
    if (fill.current) fill.current.style.transitionDuration = "";
    fill.current = el.querySelector<HTMLElement>(".nav-item-tile");
    if (fill.current) fill.current.style.transitionDuration = "0s";
    if (pill.current) pill.current.style.backgroundColor = getComputedStyle(el).getPropertyValue("--item-bg");
  };

  return (
    <nav
      ref={nav}
      aria-label={logo ? "Main navigation" : "Account"}
      className={`nav-group ${hovered ? "is-hovered" : ""} ${className}`}
      onMouseEnter={() => {
        if (isTouch()) return;
        setHovered(true);
        expand?.();
      }}
      onMouseLeave={() => {
        if (isTouch()) return;
        idle();
        setHovered(false);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          idle();
          setHovered(false);
        }
      }}
      onFocus={() => {
        setHovered(true);
        expand?.();
      }}
    >
      <div className="nav-frame" aria-hidden="true" />
      <div ref={pill} className="nav-pill" aria-hidden="true" />
      {logo && (
        <a href="#top" className="nav-item" onMouseEnter={enter} onFocus={enter}>
          <span className="nav-item-tile" />
          <span className="nav-item-label">
            <Wordmark wordRef={word} />
          </span>
        </a>
      )}
      {items.map((item, i) => (
        <a
          key={i}
          href={item.href}
          className={`nav-item ${item.tone === "accent" ? "nav-item-accent" : ""}`}
          onMouseEnter={enter}
          onFocus={enter}
        >
          <span className="nav-item-tile" />
          <span className="nav-item-label">{item.label}</span>
        </a>
      ))}
    </nav>
  );
}

type SheetState = "closed" | "opening" | "open" | "closing";

// Lassie's mobile timings (layout chunk 381087): open in 0.3s power3.out, the sheet's height in
// half that; close in 0.2s power3.out, its contents gone in the first 0.06s.
const OPEN = { duration: DURATION.fast, ease: "power3.out" };
const CLOSE = { duration: 0.2, ease: "power3.out" };

/**
 * Lassie's mobile bar: "Menu" widens the pill to the screen and opens a white sheet under it, the
 * row riding in 4px onto the sheet. The sheet lists the page's links large, then the accent action
 * full width. A link closes the sheet first, then glides to its anchor (Lenis is held while open).
 */
function MobileNav({ content, collapsed }: { content: SiteContent["nav"]; collapsed: boolean }) {
  const nav = useRef<HTMLElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<SheetState>("closed");
  const restWidth = useRef(0);
  const tl = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const w = word.current;
    if (!w || state !== "closed") return;
    gsap.to(w, { width: collapsed ? 0 : w.scrollWidth, duration: DURATION.medium, ease: EASE });
  }, [collapsed, state]);

  const restart = () => {
    tl.current?.kill();
    return (tl.current = gsap.timeline());
  };

  const open = () => {
    const n = nav.current, r = row.current, w = word.current, s = sheet.current, b = body.current;
    if (!n || !r || !w || !s || !b) return;
    const from = r.offsetWidth;
    restWidth.current = from - w.offsetWidth;
    getLenis()?.stop();
    // Commit now, so the sheet is unhidden before its height is measured for "auto".
    flushSync(() => setState("open"));
    gsap.killTweensOf(w);
    restart()
      .fromTo(n, { width: from }, { width: window.innerWidth - 32, ...OPEN }, 0)
      .to(r, { x: 4, y: 4, ...OPEN }, 0)
      .to(w, { width: w.scrollWidth, ...OPEN }, 0)
      .set(s, { opacity: 1 }, 0)
      .fromTo(s, { height: 0 }, { height: "auto", duration: 0.5 * DURATION.fast }, 0)
      .fromTo(b, { x: "-20%", opacity: 0 }, { x: 0, opacity: 1, duration: DURATION.fast, ease: "expo.out" }, 0);
  };

  const close = (then?: () => void) => {
    const n = nav.current, r = row.current, w = word.current, s = sheet.current;
    if (!n || !r || !w || !s) return;
    setState("closing");
    const target = collapsed ? 0 : w.scrollWidth;
    restart()
      .to(s, { opacity: 0, duration: 0.3 * CLOSE.duration, ease: "power1.in" }, 0)
      .to(s, { height: 0, ...CLOSE }, 0)
      .to(n, { width: restWidth.current + target, ...CLOSE }, 0)
      .to(r, { x: 0, y: 0, ...CLOSE }, 0)
      .to(w, { width: target, ...CLOSE }, 0)
      .call(() => {
        gsap.set(n, { clearProps: "width" });
        setState("closed");
        getLenis()?.start();
        then?.();
      });
  };

  useEffect(() => {
    if (state !== "open") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const follow = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const href = e.currentTarget.getAttribute("href")!;
    if (!href.startsWith("#")) return; // a page in the app: let the browser go there
    e.preventDefault();
    close(() => goToHash(href));
  };

  const shown = state !== "closed";
  const [login, signup] = actions(content);

  return (
    <nav ref={nav} aria-label="Main navigation" className={`nav-mobile ${shown ? "is-active" : ""}`}>
      <div className="nav-frame" aria-hidden="true" />
      <div ref={row} className="nav-mobile-row">
        <a href="#top" className="nav-item" onClick={state === "open" ? follow : undefined}>
          <span className="nav-item-tile nav-item-tile-on" />
          <span className="nav-item-label">
            <Wordmark wordRef={word} />
          </span>
        </a>
        <button
          type="button"
          className="nav-item"
          aria-expanded={state === "open"}
          aria-controls="mobile-sheet"
          onClick={() => (state === "closed" ? open() : state === "open" && close())}
        >
          <span className="nav-item-tile nav-item-tile-on" />
          {/* Gone while the sheet is open; "Close" takes over at the other end. */}
          <span className={`nav-item-label ${state === "open" ? "is-gone" : ""}`}>Menu</span>
        </button>
      </div>
      {state === "open" && (
        <button type="button" className="nav-mobile-close" onClick={() => close()}>
          Close
        </button>
      )}
      <div ref={sheet} id="mobile-sheet" className="nav-sheet" hidden={!shown} inert={state !== "open"}>
        <div ref={body} className="nav-sheet-body">
          {[...content.links, login!].map((item, i) => (
            <a key={i} href={item.href} className="nav-sheet-link" onClick={follow}>
              {item.label}
            </a>
          ))}
          <a href={signup!.href} className="nav-sheet-cta" onClick={follow}>
            {signup!.label}
          </a>
        </div>
      </div>
    </nav>
  );
}

/**
 * Lassie's bgTheme: over a dark page (its hero video) the hovered group's other labels turn white,
 * as they lose their tiles. Here the page is dark under the nav over the hero, until the sheet
 * rises over it, and wherever a [data-nav-dark] element in the sheet spans the nav (the journey's
 * room, once it fills the screen).
 */
function useNavTheme(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const Y = 36; // the nav's middle: 16px down, 40px tall
    let raf = 0;
    const check = () => {
      raf = 0;
      const sheet = document.querySelector<HTMLElement>(".sheet");
      const scope = sheet && sheet.getBoundingClientRect().top <= Y ? sheet : document;
      let dark = false;
      for (const el of scope.querySelectorAll<HTMLElement>("[data-nav-dark]")) {
        if (scope === document && sheet?.contains(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= Y && r.bottom > Y) {
          dark = true;
          break;
        }
      }
      root.current?.classList.toggle("is-dark", dark);
    };
    const onScroll = () => (raf ||= requestAnimationFrame(check));
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [root]);
}

/** True while the page sits at (or within a few pixels of) the top. */
function useAtTop(enabled: boolean) {
  const [top, setTop] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    const onScroll = () => setTop(window.scrollY <= 32);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [enabled]);
  return enabled && top;
}

/**
 * `dock`: the hero is an inset card (the harbor hero), so at the top of the page the nav drops a
 * little and sits inside the card's corner instead of on its edge, and lifts back once scrolled.
 */
export function Nav({ content, dock = false }: { content: SiteContent["nav"]; dock?: boolean }) {
  const [collapsed, setCollapsed] = useCollapsed();
  const root = useRef<HTMLDivElement>(null);
  const docked = useAtTop(dock);
  useNavTheme(root);

  // Kaiko's nav entrance: items drop in as the loader lifts (y -100 → 0, stagger .05, .8s joe.out).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const targets = el.querySelectorAll(".nav-group, .nav-mobile");
    if (prefersReducedMotion()) return void gsap.set(targets, { autoAlpha: 1, y: 0 });
    booted.then(() =>
      gsap.fromTo(targets, { y: -100, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.05, duration: 0.8, ease: "joe.out" }),
    );
  }, []);

  return (
    <div ref={root} className={`nav-root${docked ? " is-docked" : ""}`}>
      <PillGroup items={content.links} logo collapsed={collapsed} expand={() => setCollapsed(false)} className="nav-main" />
      <PillGroup items={actions(content)} className="nav-actions" />
      <MobileNav content={content} collapsed={collapsed} />
    </div>
  );
}
