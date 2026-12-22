"use client";

import { memo, useEffect, useRef, type ReactNode } from "react";
import type { SiteContent } from "@/lib/site/content";
import { Photo } from "../Photo";
import { Rich } from "../Rich";
import { Icon, type IconName } from "./icons";
import "./Agents.css";

/*
 * Lassie's orbit (lassie/src/sections.ts, infographic) round the headline: the sources circle in
 * from beyond the viewport, hold while the headline does, then the ring tightens onto whatever
 * follows as it rises (its `[data-orbit-target]`, the centre of the journey's frame) and the tiles fold in
 * behind it. What follows is passed as children and rides above the orbit.
 */

type Tile = { id: string; img?: keyof SiteContent["sources"]["icons"]; glyph?: IconName; angle: number; r: number; depth: number };

// Ten sources a tariff arrives as, spread round the ring. depth 1 is nearest (full size, sharp).
const TILES: Tile[] = [
  { id: "pdf", img: "pdf", angle: -96, r: 1, depth: 1 },
  { id: "anchor", glyph: "anchor", angle: -58, r: 0.92, depth: 0.72 },
  { id: "excel", img: "excel", angle: -22, r: 1.04, depth: 0.95 },
  { id: "book", glyph: "book", angle: 14, r: 0.9, depth: 0.66 },
  { id: "word", img: "word", angle: 50, r: 1, depth: 0.9 },
  { id: "ship", glyph: "ship", angle: 88, r: 0.94, depth: 0.78 },
  { id: "csv", img: "csv", angle: 126, r: 1.02, depth: 0.7 },
  { id: "calc", glyph: "calculator", angle: 160, r: 0.92, depth: 0.86 },
  { id: "zip", img: "zip", angle: 196, r: 1.04, depth: 0.74 },
  { id: "ppt", img: "powerpoint", angle: 230, r: 0.96, depth: 0.92 },
];

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const inOut = (v: number) => {
  const t = clamp(v);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
const RAD = Math.PI / 180;

/** Static markup; the effect below owns every moving node. */
const Stage = memo(function Stage({ content }: { content: SiteContent["sources"] }) {
  return (
    <>
      <div className="ag-orbit" aria-hidden="true">
        <div className="ag-orbit-stage">
          {TILES.map((t) => (
            <div key={t.id} className="ag-tile" data-tile>
              <div className={`ag-tile-face${t.depth < 0.75 ? " is-far" : ""}`}>
                {t.img ? <Photo image={content.icons[t.img]} sizes="56px" eager /> : <Icon name={t.glyph!} stroke={1.6} />}
              </div>
            </div>
          ))}
        </div>
      </div>
      <header className="ag-intro">
        <div className="ag-intro-pin">
          <h2 id="ag-title" className="ag-title" data-title>
            <span>
              <Rich>{content.title}</Rich>
            </span>
            <span className="ag-title-sub">
              <Rich>{content.sub}</Rich>
            </span>
          </h2>
        </div>
      </header>
    </>
  );
});

export function Agents({ content, children }: { content: SiteContent["sources"]; children?: ReactNode }) {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current!;
    const intro = el.querySelector<HTMLElement>(".ag-intro")!;
    const title = el.querySelector<HTMLElement>("[data-title]")!;
    const tiles = [...el.querySelectorAll<HTMLElement>("[data-tile]")];
    const stage = el.querySelector<HTMLElement>(".ag-orbit-stage")!;
    const next = el.querySelector<HTMLElement>(".ag-next");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");

    // Writes are skipped when unchanged: most frames move only a few nodes.
    type Prop = "transform" | "transformOrigin" | "opacity" | "visibility";
    let written = new WeakMap<Element, Partial<Record<Prop, string>>>();
    const set = (node: HTMLElement, prop: Prop, v: string) => {
      let prev = written.get(node);
      if (!prev) written.set(node, (prev = {}));
      if (prev[prop] === v) return;
      prev[prop] = v;
      node.style[prop] = v;
    };

    let W = 0;
    let H = 0;
    let introH = 0;
    let sectionH = 0;
    let tileW = 0;
    let tileH = 0;

    /** Where the ring closes, in the stage's frame (centred, stuck at the viewport's top). */
    const target = (top: number) => {
      const t = next?.querySelector<HTMLElement>("[data-orbit-target]");
      const r = t?.getBoundingClientRect();
      if (r && r.width > 0) return { x: r.left + r.width / 2 - W / 2, y: r.top + r.height / 2 - H / 2 };
      return { x: 0, y: Math.max(0, top + introH) };
    };

    function update() {
      const top = el.getBoundingClientRect().top;
      const s = -top; // px scrolled past the section's top
      const hold = introH - H; // the headline sits centred for this long
      const pinAt = introH; // what follows reaches the viewport's top here

      // Orbit: in from beyond the viewport to a ring round the headline, a slow turn while it
      // holds, then the ring closes onto what rises next and the tiles fold in behind it.
      const live = s > -H && s < pinAt + 2;
      set(stage, "visibility", live ? "" : "hidden");
      if (live) {
        const enter = out3((s + H) / H);
        const close = inOut((s - hold) / Math.max(1, pinAt - hold));
        const turn = clamp((s + H) / (pinAt + H));
        const R = (2.1 - 1.1 * enter) * (1 - 0.08 * clamp(s / Math.max(1, hold))) * (1 - close);
        const rx = W * (W < 768 ? 0.44 : 0.4);
        const ry = H * (W < 768 ? 0.34 : 0.37);
        const to = close > 0 ? target(top) : { x: 0, y: 0 };
        const fade = 1 - smooth((close - 0.72) / 0.26);
        tiles.forEach((node, i) => {
          const t = TILES[i];
          const a = (t.angle - 150 * (1 - turn)) * RAD;
          const x = Math.cos(a) * rx * R * t.r + to.x * close - tileW / 2;
          const y = Math.sin(a) * ry * R * t.r + to.y * close - tileH / 2;
          const k = t.depth * (1 - 0.5 * close);
          set(node, "transform", `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${k.toFixed(3)})`);
          set(node, "opacity", fade.toFixed(3));
        });
      }

      const rise = smooth((s + 0.62 * H) / (0.42 * H));
      const leave = smooth((s - hold) / (0.34 * H));
      set(title, "opacity", (rise * (1 - leave)).toFixed(3));
      set(title, "transform", `translate3d(0,${((1 - rise) * 30).toFixed(1)}px,0)`);

      // The section shrinks as it leaves: 95% by the time it is out of view, carrying on to 92% unseen.
      const exit = clamp((H - top - sectionH) / (1.6 * H));
      set(el, "transform", exit > 0 ? `scale(${(1 - 0.08 * exit).toFixed(4)})` : "");
      set(el, "transformOrigin", exit > 0 ? `50% ${(H / 2 - top).toFixed(1)}px` : "");
    }

    function measure() {
      W = window.innerWidth;
      H = window.innerHeight;
      introH = intro.offsetHeight;
      sectionH = el.offsetHeight;
      tileW = tiles[0].offsetWidth;
      tileH = tiles[0].offsetHeight;
      if (!reduced.matches) update();
    }

    let raf = 0;
    const onScroll = () => {
      if (reduced.matches || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        update();
      });
    };
    const applyMotion = () => {
      el.classList.toggle("is-reduced", reduced.matches);
      if (reduced.matches) {
        written = new WeakMap();
        el.style.transform = el.style.transformOrigin = "";
        [...tiles, title].forEach((n) => (n.style.transform = n.style.opacity = ""));
      }
      measure();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    reduced.addEventListener("change", applyMotion);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    applyMotion();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      reduced.removeEventListener("change", applyMotion);
    };
  }, []);

  return (
    <section ref={root} className="ag" id="ports" aria-labelledby="ag-title">
      <Stage content={content} />
      {children && <div className="ag-next">{children}</div>}
    </section>
  );
}
