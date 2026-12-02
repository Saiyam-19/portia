import { type RefObject, useEffect } from "react";
import { isTouch, prefersReducedMotion } from "@/lib/landing/motion";

/**
 * Eases --mx / --my (-1 → 1 across the window) on `el` toward the pointer, and stops its loop once
 * they settle, so an idle pointer costs nothing. Off on touch and under reduced motion.
 */
export function usePointerVars(root: RefObject<HTMLElement | null>, lag = 0.45) {
  useEffect(() => {
    const el = root.current;
    if (!el || isTouch() || prefersReducedMotion()) return;
    const at = { x: 0, y: 0 };
    const to = { x: 0, y: 0 };
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const k = 1 - Math.exp(-dt / lag);
      at.x += (to.x - at.x) * k;
      at.y += (to.y - at.y) * k;
      el.style.setProperty("--mx", at.x.toFixed(4));
      el.style.setProperty("--my", at.y.toFixed(4));
      raf = Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 1e-4 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      to.x = (e.clientX / window.innerWidth) * 2 - 1;
      to.y = (e.clientY / window.innerHeight) * 2 - 1;
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
    };
  }, [root, lag]);
}
