"use client";

import { useEffect, useRef, useState } from "react";
import { booted } from "@/lib/landing/boot";
import { gsap, ScrollTrigger, SplitText } from "@/lib/landing/motion";
import { Composer } from "./Composer";
import { HarborScene } from "./hero/HarborScene";
import { YardScene } from "./hero/YardScene";

/** Two takes on the hero: a long exposure of open sea in an inset card, or a container yard. */
export type HeroVariant = "harbor" | "yard";

const TITLE = (
  <>
    Port costs,
    <br />
    before you berth.
  </>
);

/**
 * Kaiko's hero: three stacked copies of the headline (gold, pale, white) whose characters flicker
 * through in sequence while the stack settles from 1.4×, over the variant's scene. The hero fills
 * the viewport and is sticky; the sheet starts below the fold and grows to full bleed as it rises
 * over it.
 */
export function Hero({ sheet, variant }: { sheet: React.RefObject<HTMLElement | null>; variant: HeroVariant }) {
  const root = useRef<HTMLElement>(null);
  const [covered, setCovered] = useState(false);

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
      gsap.set("[data-scene]", { "--in": 1 });

      // Kaiko intro (C2kuLCsq.js:2298), timings verbatim.
      const intro = gsap
        .timeline({ paused: true })
        .fromTo("[data-layer]", { scale: 1.4 }, { scale: 1, duration: 1.3, ease: "joe.out" }, 0)
        .to("[data-scene]", { "--in": 0, duration: 2.2, ease: "joe.out" }, 0)
        .to(l1, { opacity: 1, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0)
        .to(l1, { opacity: 0, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0.4)
        .to(l2, { opacity: 1, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0.1)
        .to(l2, { opacity: 0, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0.8)
        .to(l3, { opacity: 1, stagger: 0.03, duration: 0.5, ease: "joe.out" }, 0.2)
        // Preserve the input's original start time after removing the preceding subheading.
        .fromTo("[data-rise]", { y: 20, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.12, duration: 0.8, ease: "joe.out" }, 0.82)
        .call(() => ScrollTrigger.refresh(), undefined, 1.4);

      // Kaiko scrub: the copy drifts up and fades as the sheet starts to rise.
      gsap
        .timeline({ scrollTrigger: { start: 0, end: () => window.innerHeight * 0.7, scrub: true } })
        .to("[data-copy]", { yPercent: -30, ease: "none", duration: 1 })
        .to("[data-copy]", { autoAlpha: 0, ease: "none", duration: 0.7 }, 0.3);

      // The scene drifts by depth as the sheet rises over it (see HarborScene.css / YardScene.css).
      gsap.to("[data-scene]", {
        "--sp": 1,
        ease: "none",
        scrollTrigger: { start: 0, end: () => window.innerHeight, scrub: true },
      });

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

      // Once the sheet's top passes the viewport top the hero is masked; pause its loops.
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
  }, [sheet, variant]);

  const composer = (
    <div className="hero-capture" data-rise>
      <Composer />
    </div>
  );
  const title = (
    <h1 className="hero-title">
      <span data-layer className="hero-layer hero-layer-1">
        {TITLE}
      </span>
      <span data-layer className="hero-layer hero-layer-2" aria-hidden="true">
        {TITLE}
      </span>
      <span data-layer className="hero-layer hero-layer-3" aria-hidden="true">
        {TITLE}
      </span>
    </h1>
  );

  return (
    <section ref={root} id="top" className={`hero hero-${variant}${covered ? " is-covered" : ""}`} data-nav-dark>
      {variant === "yard" ? <YardScene paused={covered} composer={composer} /> : <HarborScene paused={covered} />}
      <div className="hero-grid">
        <div className="hero-copy" data-copy>
          {variant === "harbor" ? (
            <>
              <div className="hero-head">
                {title}
                {composer}
              </div>
              <hr className="hero-rule" data-rise />
              <p className="hero-sub" data-rise>
                Port dues, pilotage, towage and berth hire for every Indian port, priced from the published
                tariffs.
              </p>
            </>
          ) : (
            title
          )}
        </div>
      </div>
    </section>
  );
}
