import { getLenis } from "@/components/landing/SmoothScroll";

/*
 * In-page links. Lenis owns the scroll, so a bare "#id" jump would cut past its smoothing; and the
 * sheet rises scaled out of the hero, so a target's on-screen box is not where it lies. Each link
 * instead glides to its target's layout top (offsetTop ignores transforms). A target inside the
 * hero is the top of the page, and a link to a field (the hero's composer) also focuses it once
 * the page arrives.
 */

/** Distance from the page top in layout, before any transform. */
function layoutTop(el: HTMLElement) {
  let y = 0;
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) y += node.offsetTop;
  return y;
}

const inOutQuart = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

/** Scrolls to the anchor `hash` ("#id"). False if nothing on the page answers to it. */
export function goToHash(hash: string, { focus = true } = {}) {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  const el = id && id !== "top" ? document.getElementById(id) : null;
  if (id && id !== "top" && !el) return false;

  const y = !el || el.closest("#top") ? 0 : layoutTop(el);
  const field = el?.matches("input, textarea, select") ? el : el?.querySelector<HTMLElement>("textarea, input:not([type=hidden])");
  const arrive = () => {
    if (focus) field?.focus({ preventScroll: true });
  };

  const lenis = getLenis();
  if (!lenis) {
    window.scrollTo(0, y);
    arrive();
    return true;
  }
  const distance = Math.abs(y - window.scrollY);
  lenis.scrollTo(y, {
    // Longer for longer trips, but never a crawl: 0.9s next door, 1.8s from the foot to the top.
    duration: Math.min(1.8, 0.9 + distance / 8000),
    easing: inOutQuart,
    force: true,
    onComplete: arrive,
  });
  return true;
}

/** Sends every same-page "#id" link on the page through goToHash. Returns the remover. */
export function routeAnchors() {
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (a && goToHash(a.getAttribute("href")!)) e.preventDefault();
  };
  document.addEventListener("click", onClick);
  return () => document.removeEventListener("click", onClick);
}
