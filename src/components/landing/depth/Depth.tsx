"use client";

import { useEffect, useRef } from "react";
import { gsap, ScrollTrigger, SplitText } from "@/lib/landing/motion";
import type { SiteContent } from "@/lib/site/content";
import { Rich } from "../Rich";
import { HowCards } from "./Cards";
import { SheetGradient } from "./Gradient";
import "./Depth.css";

/**
 * "How it works": a horizontal scroll takeover. The slide sticks for as long as the row of cards
 * takes to cross it, a pixel of scroll moving the row a pixel. Then it scrolls away shrinking, with
 * a rounded foot, the way the agents section leaves (Agents.tsx), so the section after it arrives
 * on the sheet's own colour. With reduced motion the row is a plain horizontal scroller.
 */
export function Depth({ content }: { content: SiteContent["how"] }) {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const track = el.querySelector<HTMLElement>("[data-track]")!;
    const row = el.querySelector<HTMLElement>("[data-row]")!;
    const thumb = el.querySelector<HTMLElement>("[data-thumb]")!;
    const slide = el.querySelector<HTMLElement>(".depth-slide")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const ctx = gsap.context(() => {
      // HomeKaiko heading reveal (C2kuLCsq.js:848): words fade in on arrival.
      const head = el.querySelector<HTMLElement>("[data-head]")!;
      const title = new SplitText(head.querySelector("h2"), { type: "words" }).words;
      const sub = new SplitText(head.querySelector("p"), { type: "words" }).words;
      gsap
        .timeline({ defaults: { ease: "joe.out", duration: 1.2 }, scrollTrigger: { trigger: head, start: "top 75%", once: true } })
        .from(title, { opacity: 0, stagger: 0.01 }, 0)
        .from(sub, { opacity: 0, stagger: 0.01 }, 0.15);
    }, el);
    if (reduced) {
      el.classList.add("is-static");
      return () => ctx.revert();
    }

    // How far the row travels: its last card ends where the first began, at the page gutter.
    let distance = 0;
    const measure = () => {
      const pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
      const last = row.lastElementChild as HTMLElement | null;
      distance = last ? Math.max(0, last.offsetLeft + last.offsetWidth + pad - row.clientWidth) : 0;
      track.style.height = `calc(100svh + ${distance}px)`;
    };
    const place = (p: number) => {
      row.style.transform = `translate3d(${(-distance * p).toFixed(1)}px,0,0)`;
      thumb.style.transform = `scaleX(${(0.2 + 0.8 * p).toFixed(4)})`;
    };

    // Leaving: as Agents.tsx does, 1 to 0.92 over 1.6 viewports from when the slide unpins, scaled
    // about the viewport's centre, its foot rounding over the first quarter viewport.
    const leave = (exit: number) => {
      const H = window.innerHeight;
      const top = track.getBoundingClientRect().bottom - H; // the unpinned slide sits at the track's foot
      slide.style.transform = exit > 0 ? `scale(${(1 - 0.08 * exit).toFixed(4)})` : "";
      slide.style.transformOrigin = exit > 0 ? `50% ${(H / 2 - top).toFixed(1)}px` : "";
      // --slide-r is registered and not inherited (Depth.css), so this restyles the slide alone.
      slide.style.setProperty("--slide-r", `${(32 * Math.min(1, exit * 6.4)).toFixed(2)}px`);
    };
    measure();
    const st = ScrollTrigger.create({
      trigger: track,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (s) => place(s.progress),
      onRefreshInit: measure,
      onRefresh: (s) => place(s.progress),
    });
    const out = ScrollTrigger.create({
      trigger: track,
      start: "bottom bottom",
      end: () => `bottom+=${Math.round(window.innerHeight * 1.6)} bottom`,
      onUpdate: (s) => leave(s.progress),
      onRefresh: (s) => leave(s.progress),
    });
    const ro = new ResizeObserver(() => ScrollTrigger.refresh());
    ro.observe(row);

    return () => {
      ro.disconnect();
      st.kill();
      out.kill();
      ctx.revert();
      track.style.height = "";
      row.style.transform = "";
      slide.style.transform = slide.style.transformOrigin = "";
      slide.style.removeProperty("--slide-r");
    };
  }, []);

  return (
    <section ref={root} className="depth" id="how-it-works" aria-labelledby="depth-title">
      <div className="depth-track" data-track>
        <div className="depth-slide">
          <SheetGradient />
          <header className="depth-head" data-head>
            <h2 id="depth-title" className="depth-title">
              <Rich>{content.title}</Rich>
            </h2>
            <p className="depth-sub">
              <Rich>{content.sub}</Rich>
            </p>
          </header>
          <div className="hw-row" data-row>
            <HowCards cards={content.cards} />
          </div>
          <div className="hw-rail" aria-hidden="true">
            <span className="hw-thumb" data-thumb />
          </div>
        </div>
      </div>
    </section>
  );
}
