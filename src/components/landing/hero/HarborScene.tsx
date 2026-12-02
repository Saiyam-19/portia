"use client";

import { useEffect, useRef } from "react";
import { settle } from "@/lib/landing/boot";
import { usePointerVars } from "./usePointerVars";
import "./HarborScene.css";

/**
 * The "harbor" hero's backdrop: an inset card holding a long exposure of open sea. The streaks drift
 * sideways on a slow loop (CSS, on the compositor), lean a few pixels toward the pointer and sink
 * as the sheet rises (both through custom properties, so a frame costs a style recalc on one element).
 */
export function HarborScene({ paused }: { paused: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  usePointerVars(root);

  // The loader waits for the photograph to decode.
  useEffect(() => {
    const img = root.current?.querySelector("img");
    if (!img) return settle("scene");
    const ready = () => void img.decode().catch(() => {}).finally(() => settle("scene"));
    if (img.complete) ready();
    else {
      img.addEventListener("load", ready, { once: true });
      img.addEventListener("error", () => settle("scene"), { once: true });
    }
  }, []);

  return (
    <div ref={root} className={paused ? "hb is-paused" : "hb"} data-scene aria-hidden="true">
      <div className="hb-photo">
        <picture>
          <source type="image/avif" srcSet="/media/hero/sea-720.avif 720w, /media/hero/sea-1080.avif 1080w" sizes="100vw" />
          <source type="image/webp" srcSet="/media/hero/sea-720.webp 720w, /media/hero/sea-1080.webp 1080w" sizes="100vw" />
          <img src="/media/hero/sea-1080.webp" alt="" width={1080} height={1303} decoding="async" fetchPriority="high" draggable={false} />
        </picture>
      </div>
      <div className="hb-shade" />
      <div className="hb-grain" />
    </div>
  );
}
