/*
 * The pinned journey's scroll engine, after Inflight's features section (inflight.co, read with rea
 * from assets/index-*.js: the frame-to-dock spring, the nearest-row rail and the agent hand-off).
 *
 *  1. Dock. A paper window holds the headline and a dashed arrow to a lo-fi skeleton of the panel in
 *     its corner. Past a threshold a critically damped spring (not the scroll) flies the skeleton to
 *     the panel's seat, scaling the window up and away around it, then crossfades to the live panel.
 *  2. Rail. The rows scroll past the pinned panel; the one nearest the middle is the step.
 *  3. Hand-off. Across the zone after the rows a dark room grows out of the panel to the viewport,
 *     the panel lifts and fades, and its charge cards fly (staggered, last first) into the proforma's
 *     slots, losing their dark card as they land. Once every card is down the proforma is checked.
 */

export type Els = {
  runway: HTMLElement;
  pin: HTMLElement;
  room: HTMLElement;
  stage: HTMLElement;
  frame: HTMLElement;
  lofi: HTMLElement;
  lofiBody: HTMLElement;
  rows: HTMLElement;
  zone: HTMLElement;
  darkHead: HTMLElement;
  doc: HTMLElement;
  slots: HTMLElement;
  fly: HTMLElement;
};

export type Api = {
  step: (i: number) => void;
  work: (on: boolean) => void;
  flyers: (els: HTMLElement[]) => void;
};

type Box = { x: number; y: number; w: number; h: number };

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const out3 = (t: number) => 1 - (1 - t) ** 3;
const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const EASE = "cubic-bezier(.22,1,.36,1)";

/** The lo-fi panel's share of the window's height while it sits in the corner. */
const LOFI_SHARE = 0.6;
const LOFI_INSET = 22;
/** How far from the viewport top the headline is when the dock fires. */
const DOCK_AT = 136;

export function drive(els: Els, api: Api) {
  const { runway, pin, room, stage, frame, lofi, lofiBody, rows, zone, darkHead, doc, slots, fly } = els;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const backdrops = [...frame.querySelectorAll<HTMLElement>("[data-backdrop]")];
  const heading = frame.querySelector<HTMLElement>("h2");
  const sub = frame.querySelector<HTMLElement>("p");
  const arrow = frame.querySelector<SVGSVGElement>("[data-arrow]");
  const line = arrow?.querySelector<SVGPathElement>("[data-line]");
  const reveal = arrow?.querySelector<SVGPathElement>("[data-reveal]");
  const head = arrow?.querySelector<SVGPathElement>("[data-head]");
  const rowEls = [...rows.querySelectorAll<HTMLElement>("[data-row]")];

  const pinBox = () => pin.getBoundingClientRect();
  // Rects come back in screen px, but the page sheet is scaled (0.9 while the hero is up), so
  // everything measured is put back into the pin's own CSS px before it is used as a style.
  const scaleOf = (p: DOMRect) => p.width / pin.offsetWidth || 1;
  const rel = (r: DOMRect, p = pinBox()): Box => {
    const k = scaleOf(p);
    return { x: (r.left - p.left) / k, y: (r.top - p.top) / k, w: r.width / k, h: r.height / k };
  };
  const offsetIn = (el: HTMLElement, root: HTMLElement) => {
    let x = 0;
    let y = 0;
    let n: HTMLElement | null = el;
    while (n && n !== root) {
      x += n.offsetLeft;
      y += n.offsetTop;
      n = n.offsetParent as HTMLElement | null;
    }
    return { x, y };
  };

  // ── Phase 1: dock ───────────────────────────────────────
  let seat: Box | null = null; // the live panel's box in pin coordinates
  let T = 0; // px scrolled into the pinned runway
  let I = Infinity; // T at which the dock fires
  let R = 0; // spring position 0 → 1
  let V = 0; // spring velocity
  let P = 0; // spring target
  let raf = 0;
  let last = 0;
  let entered = false;
  let zoneOn = false;

  const fbox = (): Box => ({ x: frame.offsetLeft, y: frame.offsetTop, w: frame.offsetWidth, h: frame.offsetHeight });

  const measure = () => {
    const keep = stage.style.transform;
    stage.style.transform = "";
    const p = pinBox();
    const panel = stage.firstElementChild as HTMLElement;
    const pr = panel.getBoundingClientRect();
    seat = rel(pr, p);
    Object.assign(lofi.style, { left: `${seat.x}px`, top: `${seat.y}px`, width: `${seat.w}px`, height: `${seat.h}px` });
    // The skeleton is the live panel's own geometry (its [data-lofi] parts) as soft blocks.
    const k = scaleOf(p);
    const html = [...panel.querySelectorAll<HTMLElement>("[data-lofi]")]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const h = r.height / k;
        const trim = h < 40 ? h * 0.18 : 0;
        const b = { x: (r.left - pr.left) / k, y: (r.top - pr.top) / k + trim, w: r.width / k, h: h - trim * 2 };
        const radius = Math.min(14, b.h / 2);
        return `<i style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border-radius:${radius}px"></i>`;
      })
      .join("");
    lofiBody.innerHTML = html;
    stage.style.transform = keep;
    if (heading) I = frame.offsetTop + offsetIn(heading, frame).y - DOCK_AT;
    route();
  };

  /** The dashed arrow: from under the subtitle to the lo-fi panel's left edge. */
  const route = () => {
    if (!seat || !sub || !line || !reveal || !head || !arrow) return;
    const f = fbox();
    const pe = (f.h * LOFI_SHARE) / seat.h;
    const s = offsetIn(sub, frame);
    const bx = s.x + sub.offsetWidth * 0.75;
    const by = s.y + sub.offsetHeight + 18;
    const ex = f.w - seat.w * pe - LOFI_INSET - 16;
    const ey = Math.max(f.h - LOFI_INSET - seat.h * pe * 0.45, by + 80);
    const d = `M${bx} ${by}C${bx} ${by + (ey - by) * 0.85} ${ex - (ex - bx) * 0.55} ${ey} ${ex} ${ey}`;
    line.setAttribute("d", d);
    reveal.setAttribute("d", d);
    head.setAttribute("d", `M${ex - 10} ${ey - 7}L${ex} ${ey}L${ex - 10} ${ey + 7}`);
    arrow.style.opacity = "1";
  };

  const apply = () => {
    if (!seat) return;
    const f = fbox();
    const pe = (f.h * LOFI_SHARE) / seat.h;
    const corner = { x: f.x + f.w - seat.w * pe - LOFI_INSET, y: f.y + f.h - seat.h * pe - LOFI_INSET };
    const grow = (1 / pe) ** R;
    const bx = lerp(corner.x, seat.x, R);
    const lift = Math.min(T, I);
    const by = lerp(corner.y - lift, seat.y, R);
    frame.style.transform = `translate(${bx - f.x - grow * (corner.x - f.x)}px,${by - f.y - grow * (corner.y - f.y)}px) scale(${grow})`;
    frame.style.opacity = String(1 - out3(span(R, 0, 0.25)));
    const fade = String(1 - inOut(clamp(lift / (I * 0.9))));
    for (const b of backdrops) b.style.opacity = fade;
    const flight = R >= 1 ? "" : `translate(${bx - seat.x}px,${by - seat.y}px) scale(${pe * grow})`;
    lofi.style.transform = flight;
    lofi.style.opacity = String(1 - inOut(span(R, 0.4, 0.9)));
    if (!zoneOn) {
      stage.style.transform = flight;
      stage.style.opacity = R > 0.01 ? "1" : "0";
    }
    stage.style.pointerEvents = R < 0.98 ? "none" : "";
    if (!zoneOn) rows.style.opacity = String(out3(span(R, 0.75, 1)));
  };

  const spring = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    const k = P === 1 ? 6.5 : 9;
    V += (k * k * (P - R) - 2 * k * V) * dt;
    R += V * dt;
    const rest = Math.abs(P - R) < 5e-4 && Math.abs(V) < 0.002;
    if (rest) {
      R = P;
      V = 0;
    }
    apply();
    raf = rest ? 0 : requestAnimationFrame(spring);
  };

  /** The skeleton rises into the window, its blocks follow, the arrow draws to it. */
  const enter = (animate: boolean) => {
    entered = true;
    lofiBody.style.opacity = "";
    if (!animate || !reveal || !head) {
      reveal?.style.setProperty("stroke-dashoffset", "0");
      head?.style.setProperty("opacity", "1");
      return;
    }
    lofiBody.animate(
      [
        { opacity: 0, transform: "translateY(28px) scale(.96)", offset: 0 },
        { opacity: 1, offset: 0.3 },
        { opacity: 1, transform: "none", offset: 1 },
      ],
      { duration: 640, easing: EASE, fill: "backwards" },
    );
    [...lofiBody.querySelectorAll("i")]
      .sort((a, b) => a.offsetTop - b.offsetTop)
      .forEach((b, i) =>
        b.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], {
          duration: 440,
          delay: 220 + i * 45,
          easing: EASE,
          fill: "backwards",
        }),
      );
    reveal.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: 760,
      delay: 560,
      easing: "cubic-bezier(.65,0,.35,1)",
      fill: "forwards",
    });
    head.animate([{ opacity: 0, transform: "translateX(-4px)" }, { opacity: 1, transform: "none" }], {
      duration: 280,
      delay: 1240,
      easing: EASE,
      fill: "forwards",
    });
  };

  // ── Phase 2: rail ───────────────────────────────────────
  let active = -2;
  const pick = () => {
    if (R < 0.5) return -1;
    const vh = innerHeight;
    if (zone.getBoundingClientRect().top <= vh * 0.5) return rowEls.length - 1;
    let best = 0;
    let gap = Infinity;
    rowEls.forEach((r, i) => {
      const b = r.getBoundingClientRect();
      const d = Math.abs(b.top + b.height / 2 - vh / 2);
      if (d < gap) {
        gap = d;
        best = i;
      }
    });
    return best;
  };

  // ── Phase 3: hand-off ───────────────────────────────────
  type Flyer = { el: HTMLElement; real: HTMLElement; w0: number };
  let flyers: Flyer[] = [];
  let O = 0; // eased hand-off progress, chasing Pz
  let Pz = 0;
  let fe = 0;
  let zraf = 0;
  let working = false;

  const clone = () => {
    if (flyers.length) return;
    const real = [...stage.querySelectorAll<HTMLElement>(".jp-pf-list .jp-line")];
    if (!real.length) return;
    flyers = real.map((r) => {
      const el = r.cloneNode(true) as HTMLElement;
      const w0 = r.offsetWidth;
      el.classList.add("is-flying");
      el.style.cssText = `position:absolute;left:0;top:0;margin:0;width:${w0}px;transform-origin:0 0;will-change:transform`;
      fly.append(el);
      r.style.visibility = "hidden";
      return { el, real: r, w0 };
    });
    api.flyers(flyers.map((f) => f.el));
    place(O);
  };

  const unclone = () => {
    for (const f of flyers) {
      f.real.style.visibility = "";
      f.el.remove();
    }
    flyers = [];
    api.flyers([]);
  };

  const place = (o: number) => {
    const p = pinBox();
    const n = flyers.length;
    const slotEls = slots.querySelectorAll<HTMLElement>("[data-slot]");
    flyers.forEach((f, k) => {
      const slot = slotEls[k];
      if (!slot) return;
      const to = rel(slot.getBoundingClientRect(), p);
      const from = rel(f.real.getBoundingClientRect(), p);
      const lt = clamp((o - (n - 1 - k) * 0.07) / 0.6);
      const rt = inOut(lt);
      const land = span(lt, 0.45, 1);
      f.el.style.width = `${lerp(f.w0, to.w, land)}px`;
      f.el.style.transform = `translate(${lerp(from.x, to.x, rt)}px,${lerp(from.y, to.y, rt)}px) scale(${lerp(from.w / f.w0, 1, rt)})`;
      f.el.style.setProperty("--m", land.toFixed(3));
    });
  };

  const showDoc = (o: number) => {
    const t = clamp(o / 0.2);
    doc.style.opacity = String(t);
    doc.style.transform = `translateY(${16 * (1 - out3(t))}px)`;
    const k = out3(span(o, 0.56, 0.86));
    darkHead.style.opacity = String(k);
    darkHead.style.transform = `translateY(${10 * (1 - k)}px)`;
    darkHead.style.filter = k >= 1 ? "" : `blur(${(10 * (1 - k)).toFixed(2)}px)`;
  };

  const chase = () => {
    if (!flyers.length) {
      zraf = 0;
      return;
    }
    O = reduced ? Pz : O + (Pz - O) * 0.11;
    if (Math.abs(Pz - O) < 8e-4) O = Pz;
    if (O < 1 && working) {
      working = false;
      api.work(false);
    }
    place(O);
    showDoc(O);
    if (O >= 1 && !working) {
      working = true;
      api.work(true);
    }
    if (O !== Pz) zraf = requestAnimationFrame(chase);
    else {
      zraf = 0;
      if (O === 0 && fe < 0.07) unclone();
    }
  };

  const handoff = () => {
    const vh = innerHeight;
    const z = zone.getBoundingClientRect();
    fe = clamp((vh - z.top) / z.height);
    zoneOn = fe > 0;
    const grow = inOut(clamp(fe / 0.17));
    const fill = inOut(clamp(fe / 0.385));
    const fadeStage = span(fe, 0.1, 0.27);
    stage.style.transformOrigin = zoneOn ? "50% 50%" : "0 0";
    if (zoneOn) {
      stage.style.transform = `scale(${1 + 0.1 * grow})`;
      stage.style.opacity = String(1 - fadeStage);
    }
    if (seat) {
      const w = pin.offsetWidth;
      const h = pin.offsetHeight;
      room.style.transform = `translate(${lerp(seat.x, 0, fill)}px,${lerp(seat.y, 0, fill)}px)`;
      room.style.width = `${lerp(seat.w, w, fill)}px`;
      room.style.height = `${lerp(seat.h, h, fill)}px`;
      room.style.borderRadius = `${lerp(18, 0, fill)}px`;
      room.style.opacity = fill > 0 ? "1" : "0";
    }
    // Once the room fills the viewport, the nav over it reads as over a dark page (Nav.tsx).
    pin.toggleAttribute("data-nav-dark", fill > 0.98);
    // The rows live outside the pin; they leave as the room covers the page.
    if (zoneOn) rows.style.opacity = String(1 - clamp(fill / 0.3));
    if (fadeStage > 0 && !flyers.length && active === rowEls.length - 1) clone();
    if (!flyers.length) {
      showDoc(0);
      return;
    }
    Pz = span(fe, 0.14, 0.99);
    if (!zraf) zraf = requestAnimationFrame(chase);
  };

  // ── The frame loop ──────────────────────────────────────
  let tick = 0;
  const frameFn = () => {
    tick = 0;
    if (!seat) measure();
    const vh = innerHeight;
    T = Math.max(0, -runway.getBoundingClientRect().top);
    // Dock forward past the threshold; undock only once well back above it, so it never flutters.
    const want = P === 0 ? (T > I ? 1 : 0) : T < I * 0.5 ? 0 : 1;
    if (!entered && P === 0 && R === 0 && frame.getBoundingClientRect().top < vh * 0.55) enter(!reduced);
    if (want !== P) {
      if (!entered) enter(false);
      P = want;
      if (reduced) {
        R = P;
        apply();
      } else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(spring);
      }
    }
    if (!raf) apply();
    const next = pick();
    if (next !== active) {
      active = next;
      api.step(next);
    }
    handoff();
  };
  const onScroll = () => {
    if (!tick) tick = requestAnimationFrame(frameFn);
  };
  const onResize = () => {
    unclone();
    O = 0;
    seat = null;
    measure();
    apply();
    onScroll();
  };

  lofiBody.style.opacity = "0";
  stage.style.opacity = "0";
  measure();
  frameFn();
  document.fonts?.ready.then(onResize);
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onResize);
  return () => {
    removeEventListener("scroll", onScroll);
    removeEventListener("resize", onResize);
    cancelAnimationFrame(raf);
    cancelAnimationFrame(zraf);
    cancelAnimationFrame(tick);
    unclone();
  };
}
