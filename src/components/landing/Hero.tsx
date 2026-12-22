"use client";

import { useEffect, useRef, useState } from "react";
import { booted, lifted } from "@/lib/landing/boot";
import { gsap, ScrollTrigger, SplitText } from "@/lib/landing/motion";
import type { SiteContent } from "@/lib/site/content";
import { Composer } from "./Composer";
import { Rich } from "./Rich";
import { ShipHarbor } from "./ship/ShipHarbor";

/**
 * Kaiko's hero: three stacked copies of the headline (gold, sea, charcoal) whose characters
 * flicker through in sequence while the stack settles from 1.4×, over the isometric harbour, whose
 * ship sails in as the title lands. The hero fills the viewport and is sticky; the sheet starts
 * below the fold and grows to full bleed as it rises over it.
 */
export function Hero({ content, sheet }: { content: SiteContent["hero"]; sheet: React.RefObject<HTMLElement | null> }) {
  const root = useRef<HTMLElement>(null);
  const [start, setStart] = useState(false);
  const [covered, setCovered] = useState(false);
  const [sunk, setSunk] = useState(false);

  useEffect(() => {
    const el = root.current;
    const sheetEl = sheet.current;
    if (!el || !sheetEl) return;

    const cleanups: (() => void)[] = [];
    const ctx = gsap.context(() => {
      const [l1, l2, l3] = gsap.utils.toArray<HTMLElement>("[data-layer]", el).map(
        (layer) => new SplitText(layer, { type: "words, chars", charsClass: "char" }).chars,
      );
      gsap.set([l1, l2, l3], { opacity: 0 });
      gsap.set(".hero-title", { visibility: "visible" }); // hidden by CSS until split, so SSR text never flashes

      // Kaiko intro (C2kuLCsq.js:2298), timings verbatim.
      const intro = gsap
        .timeline({ paused: true })
        .fromTo("[data-layer]", { scale: 1.4 }, { scale: 1, duration: 1.3, ease: "joe.out" }, 0)
        .fromTo("[data-glow]", { opacity: 0, scale: 1.4 }, { opacity: 1, scale: 1, duration: 1.3, ease: "joe.out" }, 0)
        .to(l1, { opacity: 1, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0)
        .to(l1, { opacity: 0, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0.4)
        .to(l2, { opacity: 1, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0.1)
        .to(l2, { opacity: 0, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0.8)
        .to(l3, { opacity: 1, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0.2)
        // Preserve the input's original start time after removing the preceding subheading.
        .fromTo("[data-rise]", { y: 20, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.12, duration: 0.8, ease: "joe.out" }, 0.82)
        .call(() => setStart(true), undefined, 0.4)
        .call(() => ScrollTrigger.refresh(), undefined, 1.4);

      // Kaiko scrub: the copy drifts up and fades as the sheet starts to rise.
      gsap
        .timeline({ scrollTrigger: { start: 0, end: () => window.innerHeight * 0.7, scrub: true } })
        .to("[data-copy]", { yPercent: -30, ease: "none", duration: 1 })
        .to("[data-copy]", { autoAlpha: 0, ease: "none", duration: 0.7 }, 0.3);

      // The secondary sheet rises from below the fold, scaling from a 90% card to full bleed (origin:
      // its top edge). It is full width by the time its top is 40% down the viewport, well before it
      // covers the hero, so the content arrives settled.
      // The corner radius is tweened on the sheet and on the depth slide at its top, which clips its
      // own composited background to it: --sheet-r is registered non-inherited (globals.css), so
      // each frame restyles two elements, not the sheet.
      const rise = gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: sheetEl, start: "top bottom", end: "top 40%", scrub: true },
        })
        .fromTo(sheetEl, { scale: 0.9 }, { scale: 1 }, 0)
        .fromTo([sheetEl, sheetEl.querySelector(".depth-slide")], { "--sheet-r": "24px" }, { "--sheet-r": "0px" }, 0);
      // Every trigger inside the sheet measures through this scale, so a refresh with the sheet
      // still a 90% card (at the top of the page) would place them all 10% short. Measure at full
      // size, then put the rise back where the scroll has it.
      const unscale = () => gsap.set(sheetEl, { scale: 1 });
      const rescale = () => rise.progress(rise.scrollTrigger?.progress ?? 0);
      ScrollTrigger.addEventListener("refreshInit", unscale);
      ScrollTrigger.addEventListener("refresh", rescale);
      cleanups.push(() => {
        ScrollTrigger.removeEventListener("refreshInit", unscale);
        ScrollTrigger.removeEventListener("refresh", rescale);
      });

      // The harbour fills the hero's lower part, so the rising sheet hides it first: once the sheet's
      // top passes the figure's, it rests (and the rest of the rise has the frame to itself). Once
      // the sheet's top passes the viewport top, the whole hero is masked.
      const figure = el.querySelector<HTMLElement>(".hero-figure");
      ScrollTrigger.create({
        trigger: sheetEl,
        // Where the figure sits while the hero is stuck: its offset in the hero, plus the hero's sticky top.
        start: () => `top ${Math.min(0, window.innerHeight - el.offsetHeight) + (figure?.offsetTop ?? 0)}px`,
        onEnter: () => setSunk(true),
        onLeaveBack: () => setSunk(false),
      });
      ScrollTrigger.create({
        trigger: sheetEl,
        start: "top top",
        onEnter: () => setCovered(true),
        onLeaveBack: () => setCovered(false),
      });

      booted.then(() => intro.play()); // as the loader lifts
    }, el);

    // Stick once the hero's bottom meets the viewport's, so a hero taller than the screen is still seen whole.
    const pin = () => (el.style.top = `${Math.min(0, window.innerHeight - el.offsetHeight)}px`);
    const ro = new ResizeObserver(pin);
    ro.observe(el);
    window.addEventListener("resize", pin);

    return () => {
      cleanups.forEach((off) => off());
      ctx.revert();
      ro.disconnect();
      window.removeEventListener("resize", pin);
    };
  }, [sheet]);

  // The site editor's preview changes the headline after the intro has split and played it.
  useEffect(() => {
    if (!lifted) return;
    gsap.set(".hero-title", { visibility: "visible" });
    gsap.set(".hero-layer-1, .hero-layer-2", { opacity: 0 });
  }, [content.title]);

  return (
    <section ref={root} id="top" className={covered ? "hero is-covered" : "hero"}>
      {/* The harbour sits in the lower 45% of the hero, under the copy. */}
      <div className="hero-figure">
        <ShipHarbor start={start} paused={sunk} />
      </div>
      <div className="hero-grid">
        <div className="hero-copy" data-copy>
          <h1 key={content.title} className="hero-title">
            <span className="hero-glow" data-glow aria-hidden="true" />
            <span data-layer className="hero-layer hero-layer-1">
              <Rich>{content.title}</Rich>
            </span>
            <span data-layer className="hero-layer hero-layer-2" aria-hidden="true">
              <Rich>{content.title}</Rich>
            </span>
            <span data-layer className="hero-layer hero-layer-3" aria-hidden="true">
              <Rich>{content.title}</Rich>
            </span>
          </h1>
          <div className="hero-capture" data-rise>
            <Composer key={JSON.stringify(content)} examples={content.examples} samples={content.files} />
          </div>
        </div>
      </div>
    </section>
  );
}
