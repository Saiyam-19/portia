"use client";

import { memo, useEffect, useRef } from "react";
import { settle } from "@/lib/landing/boot";
import { MARKUP, STATIC_BOX, STATIC_SRC, WAKE_MARKUP, createHarbor } from "./engine";
import { VIEW_H, VIEW_W } from "./scene";
import "./ShipHarbor.css";

const LABEL =
  "Isometric drawing of a port with three berths: a container ship under two ship-to-shore cranes, an LPG carrier beside its loading arms and shore tanks, and a bulk carrier beside a grab unloader and coal stockpiles. Activating a ship starts its discharge.";

/** The static image's box, in percentages of the drawing's. */
const [bx, by, bw] = STATIC_BOX;
const STATIC_STYLE = { left: `${(bx / VIEW_W) * 100}%`, top: `${(by / VIEW_H) * 100}%`, width: `${(bw / VIEW_W) * 100}%` };

/** The drawing never re-renders: the engine owns every node inside it. */
const Drawing = memo(function Drawing() {
  return (
    <>
      {/* oxlint-disable-next-line nextjs/no-img-element -- an svg data uri drawn once; next/image has nothing to optimise */}
      <img className="sh-static" src={STATIC_SRC} alt="" aria-hidden="true" decoding="sync" style={STATIC_STYLE} />
      <svg className="sh-water" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: WAKE_MARKUP }} />
      <svg
      className="sh-svg"
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role="group"
      aria-label={LABEL}
      dangerouslySetInnerHTML={{ __html: MARKUP }}
      />
    </>
  );
});

export interface ShipHarborProps {
  className?: string;
  /** Sail in when true (one-way: once started the approach completes). */
  start?: boolean;
  /** Freeze the loop in place; resumes with no time jump. */
  paused?: boolean;
}

export function ShipHarbor({ className, start = true, paused = false }: ShipHarborProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLSpanElement>(null);
  const harbor = useRef<ReturnType<typeof createHarbor> | null>(null);
  const initial = useRef({ start, paused });

  useEffect(() => {
    const svg = root.current?.querySelector<SVGSVGElement>(".sh-svg");
    const water = root.current?.querySelector<SVGSVGElement>(".sh-water");
    if (!svg || !water) return;
    const h = createHarbor(svg, water, {
      ...initial.current,
      announce: (text) => {
        if (live.current) live.current.textContent = text;
      },
    });
    harbor.current = h;
    settle("harbor");
    return () => {
      h.destroy();
      harbor.current = null;
    };
  }, []);

  useEffect(() => {
    initial.current.start = start;
    harbor.current?.setStart(start);
  }, [start]);

  useEffect(() => {
    initial.current.paused = paused;
    harbor.current?.setPaused(paused);
  }, [paused]);

  return (
    <div ref={root} className={className ? `sh ${className}` : "sh"}>
      <Drawing />
      <span ref={live} className="sh-sr" aria-live="polite" />
    </div>
  );
}
