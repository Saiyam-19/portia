"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { settle } from "@/lib/landing/boot";
import { LightRays } from "./LightRays";
import { usePointerVars } from "./usePointerVars";
import { YARD_ROOF } from "./yard-roof";
import "./YardScene.css";

/**
 * The plates' pixel size, the widths encoded, and the dark container's roof as a fraction of the
 * plate's height: the origin the layers scale about, and where the composer sits before it has
 * been measured onto the roofline (yard-roof.ts).
 */
const YARD = { w: 2048, h: 1152, widths: [1280, 2048], edge: 0.5556 } as const;
const STYLE = { "--pw": YARD.w, "--ph": YARD.h, "--edge": YARD.edge } as CSSProperties;

function Plate({ layer }: { layer: "back" | "front" }) {
  const set = (ext: string) => YARD.widths.map((w) => `/media/hero/yard-${layer}-${w}.${ext} ${w}w`).join(", ");
  // Rendered width: the plate covering the hero, plus its overscan.
  const sizes = `max(106vw, ${((YARD.w / YARD.h) * 106).toFixed(1)}svh)`;
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
      <img src={`/media/hero/yard-${layer}-1280.webp`} alt="" width={YARD.w} height={YARD.h} decoding="async" fetchPriority="high" draggable={false} />
    </picture>
  );
}

/**
 * The "yard" hero's scene: stacked containers under open sky, as two plates (the sky, and the
 * containers cut from it) with sunlight raking down through the sky between them and the composer
 * tucked behind the roofline, so the stacks hide its foot. The pointer and the scroll shift the
 * layers by depth through custom properties (--mx, --my, --sp); the rays are the only canvas.
 */
/** The highest roof (as a fraction of the plate's height) between two x fractions of its width. */
function roofOver(from: number, to: number) {
  const n = YARD_ROOF.length;
  let top = 1;
  for (let i = Math.max(0, Math.floor(from * n)); i < Math.min(n, Math.ceil(to * n)); i++) top = Math.min(top, YARD_ROOF[i]!);
  return top;
}

export function YardScene({ composer, paused }: { composer: ReactNode; paused: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  usePointerVars(root);

  // Set the composer down on the highest point of the roofline under it, wherever the crop puts the
  // stacks: that roof bites its last few px and the lower ones pass under it, so no roof reaches its
  // controls and it carries no empty foot. Then tell the hero where its top landed, so the headline
  // can centre in the sky between the nav and the composer. Only the composer's size and the
  // window's move either.
  useEffect(() => {
    const el = slot.current;
    const scene = el?.parentElement;
    const hero = root.current?.parentElement;
    if (!el || !scene || !hero) return;
    const place = () => {
      const half = el.offsetWidth / 2 / scene.offsetWidth;
      el.style.setProperty("--slot-edge", roofOver(0.5 - half, 0.5 + half).toFixed(4));
      // Layout offsets, so neither the entrance nor the parallax moves the headline.
      hero.style.setProperty("--composer-top", `${Math.round(scene.offsetTop + el.offsetTop)}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    ro.observe(scene);
    return () => {
      ro.disconnect();
      hero.style.removeProperty("--composer-top");
    };
  }, []);

  // The loader waits for both plates to decode.
  useEffect(() => {
    const imgs = [...(root.current?.querySelectorAll<HTMLImageElement>(".yd-plate img") ?? [])];
    let left = imgs.length;
    const done = () => void (--left <= 0 && settle("scene"));
    if (!left) return settle("scene");
    imgs.forEach((img) => {
      const ready = () => void img.decode().catch(() => {}).finally(done);
      if (img.complete) ready();
      else {
        img.addEventListener("load", ready, { once: true });
        img.addEventListener("error", done, { once: true });
      }
    });
  }, []);

  return (
    <div ref={root} className="yd" style={STYLE} data-scene>
      <div className="yd-scene" aria-hidden="true">
        <div className="yd-layer yd-back yd-plate">
          <Plate layer="back" />
        </div>
      </div>
      <LightRays
        className="yd-rays"
        paused={paused}
        raysOrigin="top-right"
        raysColor="#fff4dc"
        raysSpeed={0.45}
        lightSpread={0.85}
        rayLength={1.6}
        rayDensity={1.2}
        tilt={14}
        raySharpness={0.7}
        glow={0.45}
        haze={0.4}
        intensity={1.2}
        fadeDistance={0.9}
        mouseInfluence={0.08}
      />
      <div className="yd-scene">
        <div ref={slot} className="yd-layer yd-slot">
          {composer}
        </div>
        <div className="yd-layer yd-front yd-plate" aria-hidden="true">
          <Plate layer="front" />
        </div>
      </div>
    </div>
  );
}
