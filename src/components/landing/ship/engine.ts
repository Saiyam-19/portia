// Runtime for the harbour: one rAF loop that advances the simulation (sim.ts), poses every part,
// re-sorts the painter's order when anything moves, and paints the frame onto a canvas.
// One engine per camera (scene.ts); in the hero, ships wait for a click.

import { DepthSorter } from "./depth";
import { axisVector, viewOf } from "./iso";
import { BERTHS, CRANE, CRANES, HERO, HULL_BOX, type Owner, PILE, SHIP, SHIP_BOXES, type Scene, VESSELS, type Vessel, halfWidth } from "./scene";
import { type Phase, type Pose, Harbor } from "./sim";
import { GRAB_HEAD, approachesFor, smoothstep } from "./timeline";
import { COVER_ROLL } from "./vessels";
import { BEACON, INK, type Shape, compile, defsOf, paintOps } from "./paint";
import { WAKE_LEVELS, Wake } from "./wake";

const CL = SHIP.y + SHIP.beam / 2;
const NAMES = ["left", "middle", "right"];

/** What each kind of ship is called, and what discharging it looks like, for the live region. */
const SAY: Record<Vessel, { name: string; act: string; working: string; done: string }> = {
  container: {
    name: "Container ship",
    act: "unload its containers onto the quay",
    working: "two cranes are moving its containers onto the quay",
    done: `${SHIP_BOXES} containers are on the quay`,
  },
  lpg: {
    name: "LPG carrier",
    act: "pump its cargo ashore",
    working: "the loading arms are coupled and its gas is being pumped to the shore tanks",
    done: "its cargo is in the shore tanks and the arms are stowed",
  },
  bulk: {
    name: "Bulk carrier",
    act: "discharge its coal",
    working: "the grab unloader is emptying its holds onto the quay conveyor",
    done: "its holds are empty and the covers are closed",
  },
};
const say = (k: number) => SAY[VESSELS[k]!];
const label = (k: number, state: string) => `${say(k).name} at the ${NAMES[k] ?? k + 1} berth, ${state}`;

export interface EngineOptions {
  /** Ships are buttons that start their unloading (the hero); otherwise each unloads once berthed. */
  interactive: boolean;
}

/** Everything one camera needs: its initial markup and the live controller. */
export function createEngine(scene: Scene, { interactive }: EngineOptions) {
  const { ITEMS, PILE_XS, P, VIEW_W, shift, hullHtml, armPart, ropesPath } = scene;
  /** A loading arm's part, cached by pose (reach and heave are both stepped). */
  const armCache = new Map<string, ReturnType<typeof armPart>>();
  const armOf = (arm: number, reach: number, heave: number) => {
    const key = `${arm}:${reach.toFixed(3)}:${heave.toFixed(2)}`;
    let part = armCache.get(key);
    if (!part) {
      part = armPart(arm, reach, heave);
      if (armCache.size >= 256) armCache.delete(armCache.keys().next().value!);
      armCache.set(key, part);
    }
    return part;
  };
  const ropeHead = (c: number) => (CRANES[c]!.kind === "grab" ? GRAB_HEAD : 1.1);
  const N = ITEMS.length;
  const approaches = approachesFor(scene);
  const newHarbor = () => new Harbor(approaches, interactive);

  // ---------------------------------------------------------------- pose → item boxes

  /** Screen offset of each item (world vector) and its world box, written into `boxes`. */
  function placeItems(pose: Pose, offsets: Float64Array, boxes: Float64Array) {
    for (let i = 0; i < N; i++) {
      const item = ITEMS[i]!;
      const o = item.owner;
      let ox = 0;
      let oy = 0;
      let oz = 0;
      let box = item.box;
      switch (o.kind) {
        case "ship": {
          const s = pose.ships[o.ship]!;
          ox = BERTHS[o.ship]! + s.dx;
          oy = s.dy;
          oz = s.heave;
          break;
        }
        case "hull": {
          // The hull is redrawn from the waterline up, so only x and y move it.
          const s = pose.ships[o.ship]!;
          ox = BERTHS[o.ship]! + s.dx;
          oy = s.dy;
          box = [box[0]!, box[1]!, box[2]!, box[3]!, 0, HULL_BOX[5]! + s.heave];
          break;
        }
        case "crane":
          ox = pose.cranes[o.crane]!.x;
          break;
        case "trolley":
          ox = pose.cranes[o.crane]!.x;
          oy = pose.cranes[o.crane]!.y;
          break;
        case "spreader":
          ox = pose.cranes[o.crane]!.x;
          oy = pose.cranes[o.crane]!.y;
          oz = pose.cranes[o.crane]!.z;
          break;
        case "ropes": {
          const c = pose.cranes[o.crane]!;
          ox = c.x;
          box = [-1.4, 1.4, c.y - 0.55, c.y + 0.55, c.z + ropeHead(o.crane), CRANE.trolleyZ];
          break;
        }
        case "box":
          ox = pose.boxes[o.box * 3]!;
          oy = pose.boxes[o.box * 3 + 1]!;
          oz = pose.boxes[o.box * 3 + 2]!;
          break;
        case "cover": {
          const s = pose.ships[o.ship]!;
          ox = BERTHS[o.ship]! + s.dx;
          oy = s.dy + o.side * COVER_ROLL * s.open;
          oz = s.heave;
          break;
        }
        case "arm": {
          // Drawn in world coordinates at berth 0 for its pose; only the berth shifts it.
          const s = pose.ships[o.ship]!;
          ox = BERTHS[o.ship]!;
          box = armOf(o.arm, s.reach, s.heave)[o.part].box;
          break;
        }
      }
      offsets[i * 3] = ox;
      offsets[i * 3 + 1] = oy;
      offsets[i * 3 + 2] = oz;
      const k = i * 6;
      boxes[k] = box[0]! + ox;
      boxes[k + 1] = box[1]! + ox;
      boxes[k + 2] = box[2]! + oy;
      boxes[k + 3] = box[3]! + oy;
      boxes[k + 4] = box[4]! + oz;
      boxes[k + 5] = box[5]! + oz;
    }
  }

  // Fixed tie-break priority: rest centre depth, so unrelated parts keep a stable DOM order.
  const PRIO = (() => {
    const v = viewOf(P);
    const depth = ITEMS.map((it) => (it.box[0]! + it.box[1]!) * v[0] + (it.box[2]! + it.box[3]!) * v[1] + (it.box[4]! + it.box[5]!) * v[2]);
    const order = depth.map((_, i) => i).sort((a, b) => depth[a]! - depth[b]! || a - b);
    const prio = new Int32Array(N);
    order.forEach((item, rank) => (prio[item] = rank));
    return prio;
  })();

  function makeSorter() {
    const v = viewOf(P);
    return new DepthSorter(N, PRIO, [v[0], v[1], v[2]], P.azimuth, P.elevation);
  }

  function measureAll(sorter: DepthSorter) {
    for (let i = 0; i < N; i++) sorter.measure(i);
  }

  /** Pure internals, exported for the offline depth check. */
  const internals = { placeItems, makeSorter, measureAll, newHarbor };

  // ---------------------------------------------------------------- initial markup (server and first client render)

  /** The drawing itself is a canvas; the svg over it carries only the ships' click targets. */
  const MARKUP = (() => {
    if (!interactive) return "";
    const harbor = newHarbor();
    return harbor.pose.ships
      .map((s, k) => `<path class="sh-hit" data-ship="${k}" role="button" tabindex="0" aria-label="${label(k, `on its way in. Activate to ${say(k).act}.`)}" d="${scene.SHIP_HITS[VESSELS[k]!]}" transform="${shift([BERTHS[k]! + s.dx, s.dy, 0])}"/>`)
      .join("");
  })();

  /** Screen units per world metre along each axis, for placing parts by their world offset. */
  const AX = axisVector(P, [1, 0, 0]);
  const AY = axisVector(P, [0, 1, 0]);
  const AZ = axisVector(P, [0, 0, 1]);

  // ---------------------------------------------------------------- live controller

  function createHarbor(svg: SVGSVGElement, canvas: HTMLCanvasElement, options: HarborOptions) {
    const ctx = canvas.getContext("2d")!;
    const hits = Array.from(svg.querySelectorAll<SVGPathElement>(".sh-hit"));

    // Every drawing compiled once; parts whose shape changes with the pose are cached per pose.
    const defs = defsOf(scene.DEFS_HTML);
    const shapes = new Map<string, Shape>();
    const shapeOf = (html: string) => {
      let shape = shapes.get(html);
      if (!shape) shapes.set(html, (shape = compile(html, defs)));
      return shape;
    };
    const posed = new Map<string, Shape>();
    const posedOf = (key: string, html: () => string) => {
      let shape = posed.get(key);
      if (!shape) {
        shape = compile(html(), defs);
        if (posed.size >= 256) posed.delete(posed.keys().next().value!);
        posed.set(key, shape);
      }
      return shape;
    };
    const fixedShape = ITEMS.map((it) => (it.owner.kind === "hull" || it.owner.kind === "arm" || it.owner.kind === "ropes" ? null : shapeOf(it.html)));
    const GROUND = shapeOf(scene.PILES_HTML + scene.BASE_HTML + scene.YARD_HTML);
    const MOORS = shapeOf(scene.MOORING_HTML).ops.map((op, j) => {
      const d = scene.MOORING_HTML.split('d="')[j + 1]!;
      const pts = d.slice(0, d.indexOf('"')).match(/-?[\d.]+/g)!.map(Number);
      let length = 0;
      for (let n = 2; n < pts.length; n += 2) length += Math.hypot(pts[n]! - pts[n - 2]!, pts[n + 1]! - pts[n - 1]!);
      return { op, length };
    });

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const harbor = newHarbor();
    harbor.reduced = reducedQuery.matches;
    const { pose } = harbor;

    const sorter = makeSorter();
    const offsets = new Float64Array(N * 3);
    const lastBoxes = new Float64Array(N * 6).fill(NaN);
    const wake = new Wake();
    const hitTransforms = hits.map(() => "");
    /** When each ship's mooring lines start drawing in (the moment it berths). */
    const moorAt: number[] = [];

    let paused = options.paused;
    let visible = false;
    let clock = 0;
    let last = 0;
    let raf = 0;
    // Development-only sampling: delivered frame cadence, including browser scheduling stalls.
    const frameGaps: number[] | undefined = process.env.NODE_ENV === "development" ? [] : undefined;
    let frameCpu = 0;

    const summary = (): Phase => {
      const p = harbor.phases;
      if (p.every((x) => x === "waiting")) return "waiting";
      if (p.some((x) => x === "approach")) return "approach";
      if (p.some((x) => x === "unloading")) return "unloading";
      if (p.every((x) => x === "unloaded")) return "unloaded";
      return "berthed";
    };
    harbor.onPhase = (k, phase) => {
      if (!interactive) {
        // No clicks here: each ship is worked as soon as it is alongside, in the order they berth.
        if (phase === "berthed") harbor.request(k);
        svg.dataset.phase = summary();
        return;
      }
      const hit = hits[k]!;
      hit.dataset.phase = phase;
      svg.dataset.phase = summary();
      if (phase === "berthed") hit.setAttribute("aria-label", label(k, `alongside. Activate to ${say(k).act}.`));
      if (phase === "unloading") options.announce(`Discharging the ${say(k).name.toLowerCase()} at the ${NAMES[k]} berth: ${say(k).working}.`);
      if (phase === "unloaded") {
        options.announce(`Discharged at the ${NAMES[k]} berth: ${say(k).done}.`);
        hit.setAttribute("aria-disabled", "true");
        hit.setAttribute("aria-label", label(k, `discharged: ${say(k).done}.`));
      }
    };

    function update(dt: number) {
      clock += dt;
      harbor.advance(dt);
      if (!harbor.reduced) emitWake(dt);
      wake.advance(dt);
    }

    function emitWake(dt: number) {
      const r = () => wake.random();
      pose.ships.forEach((ship, k) => {
        const speed = Math.hypot(ship.vx, ship.vy);
        const sx = BERTHS[k]! + ship.dx;
        const sy = ship.dy;
        const shed = (perMetre: number, emit: () => void) => {
          // Capped per frame: far out the ships are fast and off screen, and dots there are wasted.
          for (let n = Math.min(4, speed * dt * perMetre); n > 0; n--) if (r() < n) emit();
        };
        // Bow wave: shed from the stem shoulder at one lateral speed, so the world-fixed dots draw two
        // clean arms whose angle opens as the ship slows.
        shed(3.2, () => {
          const side = r() < 0.65 ? 1 : -1;
          const x = 53 + r() * 2.5;
          const out = Math.min(6, Math.max(0.6, 0.42 * speed)) * (0.82 + 0.18 * r());
          wake.emit(x + sx, CL + side * (halfWidth(x) + 0.3) + sy, 0, side * out + 0.25 * ship.vy, 3.0 + r(), 0.62);
        });
        // A weaker shoulder wave where the hull reaches full beam.
        shed(1.4, () => {
          const x = 33 + r() * 3;
          wake.emit(x + sx, CL + SHIP.beam / 2 + 0.3 + sy, 0, Math.min(3, 0.2 * speed) * (0.9 + 0.1 * r()) + 0.25 * ship.vy, 2.6 + r(), 0.42);
        });
        // Propeller wash: a dense band astern, drifting back and spreading.
        shed(5.5, () => {
          const y = CL + (r() - 0.5) * 9;
          wake.emit(-SHIP.half - 0.4 + sx, y + sy, -(0.1 * speed + r() * 0.9), (y - CL) * 0.12 + (r() - 0.5) * 0.5, 3.6 + r() * 1.6, 0.5 + 0.12 * r());
        });
        // Once alongside, a faint lap along the waterline.
        if (harbor.phases[k] !== "approach" && harbor.phases[k] !== "waiting") {
          for (let n = dt * 1.2; n > 0; n--) {
            if (r() >= n) continue;
            const x = -56 + r() * 86;
            wake.emit(x + sx, CL + SHIP.beam / 2 + 0.5 + sy, (r() - 0.5) * 0.3, 0.18 + r() * 0.2, 2.6 + r() * 1.5, 0.3);
          }
        }
      });
      // Rings of lap round the piles, steady whatever the ships do.
      for (let n = PILE_XS.length ? dt * 3 : 0; n > 0; n--) {
        if (r() >= n) continue;
        const x = PILE_XS[Math.floor(r() * PILE_XS.length)]!;
        const a = r() * Math.PI;
        wake.emit(x + Math.cos(a) * 0.9, PILE.y + Math.sin(a) * 0.9, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 2.4 + r(), 0.28);
      }
    }

    // ---------------------------------------------------------------- painting

    /** Css px per drawing unit, device px per drawing unit, and the drawing's origin on the canvas. */
    let unit = 1;
    let scale = 1;
    let originX = 0;
    let originY = 0;
    /**
     * Parts that only ever translate are painted once into bitmaps at device resolution and
     * stamped each frame: a few hundred image draws instead of thousands of paths. The stationary
     * artwork under them all is one canvas-sized bitmap.
     */
    const sprites = new Map<Shape, { img: ImageBitmap; x: number; y: number } | null>();
    let ground: ImageBitmap | null = null;

    /** A shape painted into a bitmap whose top-left sits at device px (x, y) of the canvas. */
    function bake(shape: Shape, x: number, y: number, w: number, h: number) {
      const off = new OffscreenCanvas(w, h);
      const g = off.getContext("2d")!;
      g.lineCap = g.lineJoin = "round";
      g.setTransform(scale, 0, 0, scale, originX - x, originY - y);
      paintOps(g, shape.ops, unit);
      return off.transferToImageBitmap();
    }

    /** Stamps a part moved by (dx, dy) device px, baking its bitmap the first time it is in view. */
    function stamp(shape: Shape, dx: number, dy: number) {
      let sprite = sprites.get(shape);
      if (sprite === undefined) {
        const [a, b, c, d] = shape.box;
        const pad = 2 * (scale / unit);
        const x0 = Math.floor(originX + a * scale - pad);
        const y0 = Math.floor(originY + b * scale - pad);
        const w = Math.ceil(originX + c * scale + pad) - x0;
        const h = Math.ceil(originY + d * scale + pad) - y0;
        if (x0 + dx > canvas.width || y0 + dy > canvas.height || x0 + w + dx < 0 || y0 + h + dy < 0) return;
        sprite = shape.ops.length && w > 0 && h > 0 ? { img: bake(shape, x0, y0, w, h), x: x0 - originX, y: y0 - originY } : null;
        sprites.set(shape, sprite);
      }
      if (sprite) ctx.drawImage(sprite.img, originX + sprite.x + dx, originY + sprite.y + dy);
    }

    const at = (dx: number, dy: number) => ctx.setTransform(scale, 0, 0, scale, originX + dx, originY + dy);

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // The wake, on the water under everything.
      at(0, 0);
      ctx.fillStyle = INK;
      wake.dots(P).forEach((pts, level) => {
        if (!pts.length) return;
        const [r, a] = WAKE_LEVELS[level]!;
        const ru = r / unit;
        ctx.globalAlpha = a;
        ctx.beginPath();
        for (let n = 0; n < pts.length; n += 2) {
          ctx.moveTo(pts[n]! + ru, pts[n + 1]!);
          ctx.arc(pts[n]!, pts[n + 1]!, ru, 0, Math.PI * 2);
        }
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (ground) ctx.drawImage(ground, 0, 0);

      // Mooring lines run out from each berthed ship.
      BERTHS.forEach((berth, k) => {
        const berthed = harbor.phases[k] !== "approach" && harbor.phases[k] !== "waiting";
        if (!berthed) return;
        moorAt[k] ??= clock;
        at(berth * AX[0] * scale, berth * AX[1] * scale);
        MOORS.forEach(({ op, length }, j) => {
          const m = harbor.reduced ? 1 : smoothstep(0, 1.2, clock - moorAt[k]! - j * 0.25);
          if (m <= 0 || "fill" in op) return;
          ctx.setLineDash([length, length]);
          ctx.lineDashOffset = (1 - m) * length;
          ctx.strokeStyle = op.stroke;
          ctx.lineWidth = op.width / unit;
          ctx.stroke(op.path);
        });
      });
      ctx.setLineDash([]);

      for (const i of sorter.order) {
        const o = ITEMS[i]!.owner;
        const p = i * 3;
        const dx = (offsets[p]! * AX[0] + offsets[p + 1]! * AY[0] + offsets[p + 2]! * AZ[0]) * scale;
        const dy = (offsets[p]! * AX[1] + offsets[p + 1]! * AY[1] + offsets[p + 2]! * AZ[1]) * scale;
        if (o.kind === "hull" || o.kind === "arm" || o.kind === "ropes") {
          at(dx, dy);
          paintOps(ctx, posedShape(o), unit);
          continue;
        }
        const shape = fixedShape[i]!;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        stamp(shape, dx, dy);
        if (shape.beacons.length && o.kind === "crane") {
          // A short warm flash every 2.4 s, cranes out of step.
          const t = (clock + o.crane * 0.9) % 2.4;
          ctx.globalAlpha = harbor.reduced ? 1 : 0.25 + 0.75 * Math.max(0, 1 - Math.abs(t - 0.2) / 0.2);
          ctx.fillStyle = BEACON;
          at(dx, dy);
          for (const path of shape.beacons) ctx.fill(path);
          ctx.globalAlpha = 1;
        }
      }
    }

    /** The current drawing of a part whose shape follows the pose. */
    function posedShape(o: Extract<Owner, { kind: "hull" | "arm" | "ropes" }>) {
      if (o.kind === "ropes") {
        const c = pose.cranes[o.crane]!;
        const d = ropesPath(c.y, c.z, ropeHead(o.crane));
        return posedOf(d, () => `<path class="sh-rope" d="${d}"/>`).ops;
      }
      const s = pose.ships[o.ship]!;
      if (o.kind === "hull") return posedOf(`hull:${o.ship}:${s.heave}`, () => hullHtml(s.heave, VESSELS[o.ship])).ops;
      return posedOf(`arm:${o.arm}:${o.part}:${s.reach.toFixed(3)}:${s.heave.toFixed(2)}`, () => armOf(o.arm, s.reach, s.heave)[o.part].html).ops;
    }

    function render() {
      placeItems(pose, offsets, sorter.boxes);
      // Re-sort when a part moves, ignoring the ships' swell (a few cm never changes the order).
      let moved = false;
      for (let i = 0; i < N; i++) {
        const k = i * 6;
        const kind = ITEMS[i]!.owner.kind;
        const dz = kind === "ship" || kind === "hull" || kind === "cover" ? 0 : 1;
        if (sorter.boxes[k] !== lastBoxes[k] || sorter.boxes[k + 2] !== lastBoxes[k + 2] || (dz && sorter.boxes[k + 4] !== lastBoxes[k + 4])) {
          moved = true;
          lastBoxes[k] = sorter.boxes[k]!;
          lastBoxes[k + 2] = sorter.boxes[k + 2]!;
          lastBoxes[k + 4] = sorter.boxes[k + 4]!;
        }
      }
      if (moved) {
        measureAll(sorter);
        sorter.solve();
      }
      hits.forEach((hit, k) => {
        const s = pose.ships[k]!;
        const ht = shift([BERTHS[k]! + s.dx, s.dy, s.heave]);
        if (ht !== hitTransforms[k]) {
          hitTransforms[k] = ht;
          hit.setAttribute("transform", ht);
        }
      });
      draw();
    }

    const running = () => visible && !paused && !document.hidden && !harbor.reduced && harbor.started;

    function frame(now: number) {
      raf = 0;
      // Runs at the display's refresh rate; everything advances by elapsed time.
      const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
      if (frameGaps && last) {
        frameGaps.push(now - last);
        if (frameGaps.length === 180) {
          const sorted = [...frameGaps].sort((a, b) => a - b);
          svg.dataset.frameStats = JSON.stringify({ phase: summary(), fps: +(180000 / frameGaps.reduce((a, b) => a + b, 0)).toFixed(1), p95Ms: +sorted[171]!.toFixed(1), over25Ms: frameGaps.filter((n) => n > 25).length, cpuMs: +(frameCpu / 180).toFixed(2) });
          frameGaps.length = 0;
          frameCpu = 0;
        }
      }
      last = now;
      const cpuStart = frameGaps ? performance.now() : 0;
      update(dt);
      render();
      if (frameGaps) frameCpu += performance.now() - cpuStart;
      kick();
    }

    function kick() {
      if (!running()) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        if (frameGaps) frameGaps.length = 0;
        frameCpu = 0;
      } else if (!raf) raf = requestAnimationFrame(frame);
    }

    /** One still frame (reduced motion, or a state change while stopped). */
    function still() {
      update(0);
      render();
    }

    function trigger(k: number) {
      if (!harbor.request(k)) return;
      if (harbor.phases[k] !== "berthed") options.announce(`The ${say(k).name.toLowerCase()} at the ${NAMES[k]} berth will be discharged once it is alongside.`);
      if (harbor.reduced) still();
      kick();
    }

    const shipOf = (e: Event) => Number((e.currentTarget as SVGElement).dataset.ship);
    const onClick = (e: Event) => trigger(shipOf(e));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        trigger(shipOf(e));
      }
    };
    const onVisibility = () => kick();
    const onReduced = () => {
      harbor.reduced = reducedQuery.matches;
      still();
      kick();
    };
    for (const hit of hits) {
      hit.addEventListener("click", onClick);
      hit.addEventListener("keydown", onKey);
    }
    document.addEventListener("visibilitychange", onVisibility);
    reducedQuery.addEventListener("change", onReduced);

    /**
     * The canvas covers only what can be seen of the drawing, the box of the nearest ancestor that
     * clips it (the hero's figure), at the display's resolution.
     */
    const clip = (() => {
      for (let el = canvas.parentElement?.parentElement; el; el = el.parentElement) if (getComputedStyle(el).overflow !== "visible") return el;
      return svg;
    })();
    // Match the ocean's 15 css px dot pitch along the harbour's projected world axes.
    const sinA = Math.sin((P.azimuth * Math.PI) / 180);
    const cosA = Math.cos((P.azimuth * Math.PI) / 180);
    const sinE = Math.sin((P.elevation * Math.PI) / 180);
    function fit() {
      const box = svg.getBoundingClientRect();
      const view = clip.getBoundingClientRect();
      if (!box.width || !view.width) return;
      const dpr = window.devicePixelRatio || 1;
      unit = box.width / VIEW_W;
      scale = unit * dpr;
      // The canvas sits exactly on the clipping box (on the page's pixel grid); the drawing's
      // origin within it carries any fraction.
      const left = view.left - box.left;
      const top = view.top - box.top;
      const w = Math.round(view.width * dpr);
      const h = Math.round(view.height * dpr);
      Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${w / dpr}px`, height: `${h / dpr}px` });
      canvas.width = w;
      canvas.height = h;
      ctx.lineCap = ctx.lineJoin = "round";
      originX = -left * dpr;
      originY = -top * dpr;
      for (const sprite of sprites.values()) sprite?.img.close();
      sprites.clear();
      ground?.close();
      ground = bake(GROUND, 0, 0, w, h);
      wake.setStep(15 / (unit * P.scale * Math.hypot(sinA, cosA * sinE)), 15 / (unit * P.scale * Math.hypot(cosA, sinA * sinE)));
      draw();
    }
    const resize = new ResizeObserver(fit);
    resize.observe(svg);
    resize.observe(clip);
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1]!.isIntersecting;
        kick();
      },
      { rootMargin: "120px 0px" },
    );
    io.observe(svg);

    svg.dataset.phase = "waiting";
    if (options.start) harbor.start();
    fit();
    still();

    return {
      setStart(next: boolean) {
        if (next && !harbor.started) {
          harbor.start(); // one-way: once sailing, they arrive
          still();
        }
        kick();
      },
      setPaused(next: boolean) {
        paused = next;
        kick();
      },
      destroy() {
        if (raf) cancelAnimationFrame(raf);
        io.disconnect();
        resize.disconnect();
        for (const hit of hits) {
          hit.removeEventListener("click", onClick);
          hit.removeEventListener("keydown", onKey);
        }
        document.removeEventListener("visibilitychange", onVisibility);
        reducedQuery.removeEventListener("change", onReduced);
        for (const sprite of sprites.values()) sprite?.img.close();
        ground?.close();
      },
    };
  }

  return { MARKUP, createHarbor, internals };
}

export interface HarborOptions {
  start: boolean;
  paused: boolean;
  announce: (text: string) => void;
}

export type Engine = ReturnType<typeof createEngine>;

export const HERO_ENGINE = createEngine(HERO, { interactive: true });

/** The hero's engine under its original names (the depth proof and ShipHarbor use these). */
export const { MARKUP, createHarbor, internals } = HERO_ENGINE;
