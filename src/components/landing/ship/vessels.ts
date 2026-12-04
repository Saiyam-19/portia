// The two vessels that are not container ships, and the shore gear that works them: an LPG carrier
// (pressure tanks on deck, a midship manifold) served by two marine loading arms and a tank farm,
// and a gearless bulk carrier (five hatches with side-rolling covers) served by a grab unloader,
// its hopper and a quay conveyor to the stockpiles. Same world as scene.ts: metres, x along the
// quay, y out to sea, z up; a ship's parts sit at berth 0 and rest (deck at SHIP.deck).
//
// Every part is one sortable world box that never passes into another (see depth.ts), so parts
// that wrap or cross another are cut where they meet: coaming walls round the hold, catwalk bridges
// in the gaps between tanks, a loading arm split from its riser.

import { type Plane, type Point3, type Projection, type SolidPaths, beamOf, boxOf, cylinderOf, drumOf, drumSeam, loftOf, poly, roundedPlan, seg } from "./iso";

export type Material =
  | "steel"
  | "concrete"
  | "hull"
  | "deck"
  | "dark"
  | "pile"
  | "rust"
  | "gold"
  | "pale"
  | "sea"
  | "maroon"
  | "tank"
  | "coal";

/** The scene's drawing helpers, for one camera. */
export interface Draw {
  P: Projection;
  /** The coordinate of a face toward the viewer, of two (y faces). */
  nearY: (lo: number, hi: number) => number;
  solid: (p: SolidPaths, m: Material, inner?: string) => string;
  lines: (d: string, cls?: string) => string;
  quad: (pts: Point3[]) => string;
}

export interface Part {
  box: number[];
  html: string;
}

const DECK = 4;
const SIDE = 1.6; // the hull's quay side (world y) at the parallel body
const BEAM = 15.5;
const CL = SIDE + BEAM / 2;

// ---------------------------------------------------------------- LPG carrier

/** Pressure tanks on saddles, port to starboard on the centre line: [x0, x1]. */
export const LPG_TANKS: [number, number][] = [
  [-40, -23],
  [-21, -7],
  [7, 21],
  [23, 40],
];
const TANK = { r: 4.4, cz: DECK + 0.9 + 4.4 };
const TANK_TOP = TANK.cz + TANK.r;
/** The catwalk that runs along the tank tops, and the cargo line slung under it. */
const WALK = { y0: CL + 1.2, y1: CL + 2.4, z: 15.6, post: CL + 1.4, pipeY: CL + 2.1, pipeZ: 14.95 };
/** Manifold crossovers (x), and the flange face on the quay side the loading arms couple to. */
export const MANIFOLD_X = [-2.5, 0, 2.5];
export const MANIFOLD = { z: 6.4, face: SIDE + 0.3 };

function catwalk(d: Draw, x0: number, x1: number, postsFrom: number) {
  const { P, solid, lines } = d;
  const posts: string[] = [];
  const n = Math.max(1, Math.round((x1 - x0) / 4));
  for (let i = 0; i <= n; i++) {
    const x = x0 + 0.4 + ((x1 - x0 - 0.8) * i) / n;
    posts.push(solid(boxOf(x - 0.12, WALK.post - 0.12, postsFrom, x + 0.12, WALK.post + 0.12, WALK.z, P), "steel"));
  }
  const pipe = solid(drumOf("x", x0, x1, WALK.pipeY, WALK.pipeZ, 0.26, P, 12), "steel");
  const walk = solid(boxOf(x0, WALK.y0, WALK.z, x1, WALK.y1, WALK.z + 0.2, P), "steel");
  const y = d.nearY(WALK.y0, WALK.y1);
  const rail: string[] = [seg([x0, y, WALK.z + 1.05], [x1, y, WALK.z + 1.05], P), seg([x0, y, WALK.z + 0.6], [x1, y, WALK.z + 0.6], P)];
  for (let i = 0; i <= n * 2; i++) {
    const x = x0 + ((x1 - x0) * i) / (n * 2);
    rail.push(seg([x, y, WALK.z + 0.2], [x, y, WALK.z + 1.05], P));
  }
  return posts.join("") + pipe + walk + lines(rail.join(""), "sh-l");
}

/** Deck parts of the LPG carrier (the forecastle, accommodation and railing are shared). */
export function lpgShipParts(d: Draw): Part[] {
  const { P, solid, lines, quad } = d;
  const parts: Part[] = [];

  // Cargo compressor house, between the accommodation and the first tank.
  {
    const [x0, x1, y0, y1, z1] = [-43.8, -41.2, CL - 3.4, CL + 3.4, 8.2];
    const fy = d.nearY(y0, y1);
    const door = quad([[x0 + 0.5, fy, DECK], [x0 + 1.5, fy, DECK], [x0 + 1.5, fy, DECK + 2.0], [x0 + 0.5, fy, DECK + 2.0]]);
    const louvres: string[] = [];
    for (let y = y0 + 0.9; y < y1 - 0.8; y += 0.45) louvres.push(seg([x1, y, DECK + 2.2], [x1, y, DECK + 3.4], P));
    const vent = solid(cylinderOf(-42.5, CL - 1.6, 0.3, z1, 0.9, P, 10), "steel");
    parts.push({
      box: [x0, x1, y0, y1, DECK, z1 + 0.9],
      html: solid(boxOf(x0, y0, DECK, x1, y1, z1, P), "steel", lines(louvres.join(""), "sh-l") + lines(door, "sh-win")) + vent,
    });
  }

  // The tanks: saddles, shell with girth welds, a dome with its valves, and the catwalk on top.
  for (const [x0, x1] of LPG_TANKS) {
    const xc = (x0 + x1) / 2;
    const saddles = [x0 + 2.4, x1 - 2.4]
      .map((x) => solid(boxOf(x - 0.5, CL - 3.4, DECK, x + 0.5, CL + 3.4, DECK + 1.7, P), "dark"))
      .join("");
    const welds: string[] = [];
    for (let i = 1; i < 3; i++) welds.push(drumSeam("x", x0 + ((x1 - x0) * i) / 3, CL, TANK.cz, TANK.r, P));
    const shell = solid(drumOf("x", x0, x1, CL, TANK.cz, TANK.r, P, 28), "tank", lines(welds.join(""), "sh-l"));
    const dome =
      solid(cylinderOf(xc, CL, 0.95, TANK_TOP - 0.2, 1.4, P, 16), "tank") +
      solid(cylinderOf(xc, CL, 1.2, TANK_TOP + 1.2, 0.25, P, 16), "steel") +
      [-0.5, 0.5].map((dx) => solid(cylinderOf(xc + dx, CL - 0.2, 0.2, TANK_TOP + 1.45, 0.6, P, 10), "dark")).join("");
    // Posts land on the shell where the catwalk runs, a little off the crown.
    const onShell = TANK.cz + Math.sqrt(TANK.r ** 2 - (WALK.post - CL) ** 2) - 0.15;
    parts.push({
      box: [x0, x1, CL - TANK.r, CL + TANK.r, DECK, WALK.z + 1.05],
      html: saddles + shell + dome + catwalk(d, x0 + 0.4, x1 - 0.4, onShell),
    });
  }

  // Catwalk bridges over the gaps between tanks (the middle gap is the manifold's).
  for (const [x0, x1] of [
    [-23, -21],
    [21, 23],
  ] as const) {
    parts.push({ box: [x0, x1, WALK.y0, WALK.y1, DECK, WALK.z + 1.05], html: catwalk(d, x0, x1, DECK) });
  }

  // Manifold: crossovers from side to side with flanges on both, drip trays, stools and a hose crane.
  {
    const [y0, y1] = [MANIFOLD.face, SIDE + BEAM - 0.25];
    const trays = [
      [y0 + 0.1, y0 + 1.6],
      [y1 - 1.6, y1 - 0.1],
    ]
      .map(([a, b]) => solid(boxOf(-3.6, a!, DECK, 3.6, b!, DECK + 0.45, P), "dark"))
      .join("");
    const stools = MANIFOLD_X.flatMap((x) => [5.2, CL, 13.5].map((y) => solid(boxOf(x - 0.25, y - 0.3, DECK, x + 0.25, y + 0.3, MANIFOLD.z - 0.3, P), "steel"))).join("");
    const pipes = MANIFOLD_X.map(
      (x) =>
        solid(drumOf("y", y0 + 0.25, y1 - 0.25, x, MANIFOLD.z, 0.32, P, 14), "steel") +
        solid(drumOf("y", y0, y0 + 0.25, x, MANIFOLD.z, 0.6, P, 16), "steel") +
        solid(drumOf("y", y1 - 0.25, y1, x, MANIFOLD.z, 0.6, P, 16), "gold"),
    ).join("");
    const post = (x: number) => solid(boxOf(x - 0.14, WALK.post - 0.14, DECK, x + 0.14, WALK.post + 0.14, WALK.z, P), "steel");
    // Hose-handling crane, its jib stowed fore and aft over the crossovers.
    const crane =
      solid(cylinderOf(4.6, 5.2, 0.5, DECK, 6.4, P, 14), "pale") +
      solid(beamOf([4.6, 5.2, 10.1], [-4.9, 5.2, 11.1], 0.24, P), "pale") +
      lines(seg([-4.9, 5.2, 10.9], [-4.9, 5.2, 9.9], P), "sh-rope") +
      solid(boxOf(-5.2, 4.9, 9.3, -4.6, 5.5, 9.9, P), "dark");
    parts.push({
      box: [-6.1, 6.1, y0, y1, DECK, WALK.z + 1.05],
      html: post(-5.8) + trays + stools + pipes + crane + post(5.8) + catwalk(d, -6.1, 6.1, WALK.z),
    });
  }
  return parts;
}

// ---------------------------------------------------------------- bulk carrier

/** Hatch centres (x) and the hatch opening: half length, half breadth; coamings rise to COAMING. */
export const HATCHES = [-33, -16.5, 0, 16.5, 33];
const HATCH = { hl: 5.5, hw: 3.5, t: 0.35 };
const COAMING = DECK + 2.2;
/** The top of the cargo heaped in each hold, where the grab bites. */
export const CARGO_TOP = DECK + 1.5;
/** How far each cover panel rolls outboard when open. */
export const COVER_ROLL = 3.8;
const COVER_TOP = COAMING + 0.65;

export function bulkShipParts(d: Draw): Part[] {
  const { P, solid, lines } = d;
  const parts: Part[] = [];
  for (const xc of HATCHES) {
    const [x0, x1] = [xc - HATCH.hl, xc + HATCH.hl];
    const [y0, y1] = [CL - HATCH.hw, CL + HATCH.hw];
    const t = HATCH.t;
    // Cargo: a heap of coal filling the hold to just under the coaming.
    {
      const base: Plane[] = [[x0 + t, y0 + t], [x1 - t, y0 + t], [x1 - t, y1 - t], [x0 + t, y1 - t]];
      const top: Plane[] = [[x0 + 2.2, y0 + 1.5], [x1 - 2.2, y0 + 1.5], [x1 - 2.2, y1 - 1.5], [x0 + 2.2, y1 - 1.5]];
      parts.push({
        box: [x0 + t, x1 - t, y0 + t, y1 - t, DECK, CARGO_TOP],
        html: solid(boxOf(x0 + t, y0 + t, DECK, x1 - t, y1 - t, DECK + 0.7, P), "coal") + solid(loftOf(base, DECK + 0.7, top, CARGO_TOP, P), "coal"),
      });
    }
    // Coaming walls, cut at the corners so the grab can work inside them.
    const bracketsX = (y: number) => {
      const out: string[] = [];
      for (let x = x0 + 1.1; x < x1 - 0.5; x += 1.83) out.push(seg([x, y, DECK], [x, y, COAMING - 0.35], P));
      return out.join("");
    };
    const rim = (b: number[]) => seg([b[0]!, d.nearY(b[2]!, b[3]!), COAMING - 0.35], [b[1]!, d.nearY(b[2]!, b[3]!), COAMING - 0.35], P);
    for (const b of [
      [x0, x1, y0, y0 + t],
      [x0, x1, y1 - t, y1],
    ]) {
      const box = [b[0]!, b[1]!, b[2]!, b[3]!, DECK, COAMING];
      const near = d.nearY(b[2]!, b[3]!);
      parts.push({ box, html: solid(boxOf(b[0]!, b[2]!, DECK, b[1]!, b[3]!, COAMING, P), "steel", lines(bracketsX(near) + rim(b), "sh-l")) });
    }
    for (const [a, b] of [
      [x0, x0 + t],
      [x1 - t, x1],
    ] as const) {
      parts.push({ box: [a, b, y0 + t, y1 - t, DECK, COAMING], html: solid(boxOf(a, y0 + t, DECK, b, y1 - t, COAMING, P), "steel") });
    }
    // Outboard frames the panels roll onto: an end post at each end and a rail on top.
    for (const [a, b] of [
      [CL - HATCH.hw - COVER_ROLL - 0.2, y0],
      [y1, CL + HATCH.hw + COVER_ROLL + 0.2],
    ] as const) {
      const posts = [x0 + 0.2, x1 - 0.6].map((x) => solid(boxOf(x, a + 0.3, DECK, x + 0.4, b - 0.3, COAMING - 0.4, P), "steel")).join("");
      const rails = [a, b - 0.45].map((y) => solid(boxOf(x0, y, COAMING - 0.4, x1, y + 0.45, COAMING, P), "steel")).join("");
      parts.push({ box: [x0, x1, a, b, DECK, COAMING], html: posts + rails });
    }
  }
  // Mushroom vents between the hatches, both sides.
  const gaps = HATCHES.slice(1).map((x, i) => (x + HATCHES[i]!) / 2);
  for (const g of [HATCHES[0]! - HATCH.hl - 2.2, ...gaps]) {
    const vent = (y: number) => solid(cylinderOf(g, y, 0.42, DECK, 1.3, P, 12), "steel") + solid(cylinderOf(g, y, 0.75, DECK + 1.3, 0.35, P, 14), "steel");
    parts.push({ box: [g - 0.8, g + 0.8, CL - 6.2, CL + 6.2, DECK, DECK + 1.65], html: vent(CL - 5.4) + vent(CL + 5.4) });
  }
  return parts;
}

/** The hatch cover panels, closed: two per hatch, `side` -1 rolls toward the quay, +1 out to sea. */
export function bulkCovers(d: Draw): (Part & { side: -1 | 1 })[] {
  const { P, solid, lines } = d;
  const out: (Part & { side: -1 | 1 })[] = [];
  for (const xc of HATCHES) {
    const [x0, x1] = [xc - HATCH.hl - 0.15, xc + HATCH.hl + 0.15];
    for (const side of [-1, 1] as const) {
      const [y0, y1] = side < 0 ? [CL - HATCH.hw - 0.1, CL - 0.02] : [CL + 0.02, CL + HATCH.hw + 0.1];
      const ribs: string[] = [];
      for (let x = x0 + 1.1; x < x1 - 0.5; x += 1.1) ribs.push(seg([x, y0, COVER_TOP], [x, y1, COVER_TOP], P));
      const near = d.nearY(y0, y1);
      const skirt = seg([x0, near, COAMING + 0.22], [x1, near, COAMING + 0.22], P);
      out.push({ side, box: [x0, x1, y0, y1, COAMING, COVER_TOP], html: solid(boxOf(x0, y0, COAMING, x1, y1, COVER_TOP, P), "deck", lines(ribs.join(""), "sh-k") + lines(skirt, "sh-hl")) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- grab unloader (parts on a crane at x = 0)

export const GRAB = { hx: 1.7, hy: 1.4, h: 3.4 };
/** Where the grab drops its load: over the hopper on the unloader's portal (y, grab bottom z). */
export const HOPPER = { y: -8.35, z: 21.0 };

export function hopperParts(d: Draw): Part[] {
  const { P, solid, lines } = d;
  const [y0, y1] = [-12.2, -4.6];
  const deck = solid(boxOf(-8.4, y0, 14.2, 8.4, y1, 14.8, P), "steel");
  const bottom: Plane[] = [[-1.6, -9.6], [1.6, -9.6], [1.6, -7.1], [-1.6, -7.1]];
  const top: Plane[] = [[-4.2, -11.8], [4.2, -11.8], [4.2, -4.9], [-4.2, -4.9]];
  const heap: Plane[] = [[-3.4, -11.0], [3.4, -11.0], [3.4, -5.7], [-3.4, -5.7]];
  const hopper = solid(loftOf(bottom, 14.8, top, 20.4, P), "pale", lines(poly(heap.map(([x, y]): Point3 => [x, y, 20.4]), P, true), "sh-l"));
  const grid = solid(boxOf(-4.3, -11.9, 20.4, 4.3, -4.8, 20.75, P), "dark");
  return [
    { box: [-8.4, 8.4, y0, y1, 14.2, 14.8], html: deck },
    { box: [-4.3, 4.3, -11.9, -4.8, 14.8, 20.75], html: hopper + grid },
    { box: [-1.0, 1.0, -9.4, -7.2, 5.8, 14.2], html: solid(boxOf(-1.0, -9.4, 5.8, 1.0, -7.2, 14.2, P), "pale") },
  ];
}

/** A closed clamshell grab, its bottom at z = 0, centred on the hoist. */
export function grabHtml(d: Draw) {
  const { P, solid } = d;
  const { hx, hy } = GRAB;
  const lip: Plane[] = [[-hx, -0.25], [hx, -0.25], [hx, 0.25], [-hx, 0.25]];
  const belly: Plane[] = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
  const shells = solid(loftOf(lip, 0, belly, 1.6, P), "gold") + solid(boxOf(-hx, -hy, 1.6, hx, hy, 2.0, P), "gold");
  const arms = [-1, 1].map((s) => solid(beamOf([s * (hx - 0.3), 0, 2.0], [s * 0.35, 0, 2.9], 0.14, P), "dark")).join("");
  const head = solid(boxOf(-0.6, -0.5, 2.6, 0.6, 0.5, GRAB.h, P), "dark");
  return shells + arms + head;
}

// ---------------------------------------------------------------- marine loading arms (LPG berth)

/**
 * Each arm's outer arm and coupler run in the plane of its manifold crossover (x = xa); the riser
 * and inner arm stand in a plane further from the viewer (xa - offset), the two joined by the apex
 * pin. Each member is its own sortable box: riser, inner arm and outer arm never share space.
 */
export const ARMS_X = [MANIFOLD_X[0]!, MANIFOLD_X[2]!];
const ARM = { riserY: -8.0, swivelZ: 14.0, l1: 9, l2: 9, offset: 1.4, riserTop: 13.4 };
/** Stowed: inner arm upright, outer arm hanging back over the quay. */
const STOW: [number, number] = (() => {
  const a = (30 * Math.PI) / 180;
  return [ARM.riserY - ARM.l2 * Math.sin(a), ARM.swivelZ + ARM.l1 - ARM.l2 * Math.cos(a)];
})();
/** The outer arm's end when coupled (y; z above the ship's heave), and the coupler's face. */
const COUPLED: [number, number] = [MANIFOLD.face - 0.95, MANIFOLD.z];
const FACE = MANIFOLD.face - 0.05;

/** The fixed part of an arm: plinth, riser and its valve. */
export function armBase(d: Draw, xa: number): Part {
  const { P, solid, lines } = d;
  const xi = xa - ARM.offset;
  const y = ARM.riserY;
  const plinth = solid(boxOf(xi - 0.6, y - 1.2, 3, xi + 0.6, y + 1.2, 3.7, P), "concrete");
  const riser = solid(cylinderOf(xi, y, 0.42, 3.7, ARM.riserTop - 3.7, P, 14), "steel");
  const valve = solid(cylinderOf(xi, y, 0.55, 6.2, 0.7, P, 14), "dark");
  const wheel = lines(seg([xi, y - 0.6, 7.4], [xi, y + 0.6, 7.4], P), "sh-l");
  return { box: [xi - 0.6, xi + 0.6, y - 1.2, y + 1.2, 3, ARM.riserTop], html: plinth + riser + valve + wheel };
}

/**
 * The moving members of an arm at `reach` (0 stowed, 1 coupled) with the ship at `heave`, in world
 * coordinates at berth 0: the coupler swings out on a lifted arc and the apex follows by inverse
 * kinematics, elbow up, so it stays over the quay. `inner` is the swivel, inner arm and
 * counterweight; `outer` the apex pin, outer arm and coupler.
 */
export function armPose(d: Draw, xa: number, reach: number, heave: number): { inner: Part; outer: Part } {
  const { P, solid } = d;
  const xi = xa - ARM.offset;
  const s = Math.min(1, Math.max(0, reach));
  const S: [number, number] = [ARM.riserY, ARM.swivelZ];
  const T: [number, number] = [COUPLED[0], COUPLED[1] + heave];
  const C: [number, number] = [STOW[0] + (T[0] - STOW[0]) * s, STOW[1] + (T[1] - STOW[1]) * s + 4 * Math.sin(Math.PI * s)];
  const dy = C[0] - S[0];
  const dz = C[1] - S[1];
  const dist = Math.min(ARM.l1 + ARM.l2 - 1e-3, Math.max(Math.abs(ARM.l2 - ARM.l1) + 1e-3, Math.hypot(dy, dz)));
  const a = (ARM.l1 ** 2 - ARM.l2 ** 2 + dist ** 2) / (2 * dist);
  const h = Math.sqrt(Math.max(0, ARM.l1 ** 2 - a ** 2));
  const [uy, uz] = [dy / dist, dz / dist];
  const mid: [number, number] = [S[0] + a * uy, S[1] + a * uz];
  const cands: [number, number][] = [
    [mid[0] - h * uz, mid[1] + h * uy],
    [mid[0] + h * uz, mid[1] - h * uy],
  ];
  const A = cands[0]![1] >= cands[1]![1] ? cands[0]! : cands[1]!;
  // Counterweight on a lever past the swivel, balancing the inner arm.
  const back: [number, number] = [S[0] - ((A[0] - S[0]) / ARM.l1) * 2.4, S[1] + 1.2];
  const inner =
    solid(beamOf([xi, back[0], back[1]], [xi, S[0], S[1]], 0.18, P), "steel") +
    solid(boxOf(xi - 0.6, back[0] - 0.6, back[1] - 0.8, xi + 0.6, back[0] + 0.6, back[1] + 0.8, P), "dark") +
    solid(drumOf("x", xi - 0.55, xi + 0.55, S[0], S[1], 0.6, P, 14), "dark") +
    solid(beamOf([xi, S[0], S[1]], [xi, A[0], A[1]], 0.3, P), "pale");
  const outer =
    solid(drumOf("x", xi + 0.62, xa + 0.42, A[0], A[1], 0.5, P, 14), "steel") +
    solid(beamOf([xa, A[0], A[1]], [xa, C[0], C[1] + 0.5], 0.28, P), "pale") +
    solid(drumOf("x", xa - 0.42, xa + 0.42, C[0], C[1] + 0.5, 0.42, P, 12), "dark") +
    solid(drumOf("y", Math.min(C[0] - 0.4, FACE - 0.9), FACE, xa, C[1], 0.4, P, 14), "gold");
  const iy = [S[0], A[0], back[0]];
  const iz = [S[1], A[1], back[1]];
  return {
    inner: { box: [xi - 0.62, xi + 0.62, Math.min(...iy) - 0.65, Math.max(...iy) + 0.65, ARM.riserTop, Math.max(...iz) + 0.85], html: inner },
    outer: {
      box: [xi + 0.62, xa + 0.45, Math.min(A[0], C[0] - 0.4, FACE - 0.9) - 0.55, Math.min(Math.max(A[0], C[0]) + 0.55, FACE), Math.min(C[1] - 0.45, A[1] - 0.55), Math.max(A[1], C[1]) + 0.95],
      html: outer,
    },
  };
}

// ---------------------------------------------------------------- shore: tank farm and bulk yard

/** Behind the LPG berth: the pipe rack back from the arms, a header, and three storage bullets. */
export function tankFarm(d: Draw, x: number): Part[] {
  const { P, solid, lines } = d;
  const parts: Part[] = [];
  const z = 3;
  const [rack0, rack1] = [-26.0, ARM.riserY - 1.4];
  const sleepers: string[] = [];
  for (let y = rack1 - 1; y > rack0; y -= 4) sleepers.push(solid(boxOf(x - 3.6, y - 0.35, z, x + 3.6, y + 0.35, z + 0.6, P), "concrete"));
  const pipes = ARMS_X.map((xa) => solid(drumOf("y", rack0, rack1, x + xa - ARM.offset, z + 0.95, 0.32, P, 12), "steel")).join("");
  parts.push({ box: [x - 3.6, x + 3.6, rack0, rack1, z, z + 1.3], html: sleepers.join("") + pipes });
  parts.push({ box: [x - 17, x + 17, -27.6, -26.6, z, z + 1.5], html: solid(drumOf("x", x - 17, x + 17, -27.1, z + 0.95, 0.45, P, 14), "steel") });
  for (const yc of [-30.6, -36.7, -42.8]) {
    const r = 2.6;
    const cz = z + 0.9 + r;
    const saddles = [x - 11, x + 11].map((sx) => solid(boxOf(sx - 0.5, yc - 2.0, z, sx + 0.5, yc + 2.0, z + 1.6, P), "concrete")).join("");
    const welds = [-6, 0, 6].map((dx) => drumSeam("x", x + dx, yc, cz, r, P)).join("");
    const nozzle = solid(cylinderOf(x - 8, yc, 0.35, cz + r - 0.15, 0.7, P, 10), "steel") + solid(cylinderOf(x + 4, yc, 0.5, cz + r - 0.15, 0.5, P, 12), "dark");
    parts.push({ box: [x - 15, x + 15, yc - r, yc + r, z, cz + r + 0.6], html: saddles + solid(drumOf("x", x - 15, x + 15, yc, cz, r, P, 28), "tank", lines(welds, "sh-l")) + nozzle });
  }
  return parts;
}

/** Coal stockpiles behind the bulk berth, as long trimmed heaps. */
export function stockpiles(d: Draw, spans: [number, number][]): Part[] {
  const { P, solid } = d;
  const [y0, y1] = [-43.6, -28.5];
  const z = 3;
  return spans.map(([x0, x1]) => {
    const base = roundedPlan({ x: x0, y: y0, w: x1 - x0, d: y1 - y0, r: 4 }, 4);
    const top = roundedPlan({ x: x0 + 5, y: y0 + 4.6, w: x1 - x0 - 10, d: y1 - y0 - 9.2, r: 1.4 }, 4);
    return { box: [x0, x1, y0, y1, z, z + 4.5], html: solid(loftOf(base, z, top, z + 4.5, P), "coal") };
  });
}

/**
 * The quay conveyor under the unloader's track, between the crane rails: a belt on trestles that
 * runs off along the quay into a transfer tower.
 */
export function quayConveyor(d: Draw, x0: number, x1: number): Part[] {
  const { P, solid, lines } = d;
  const [y0, y1] = [-10.2, -6.4];
  const z = 3;
  const legs: string[] = [];
  for (let x = x1 - 2; x > x0 + 1; x -= 6) legs.push(solid(boxOf(x - 0.25, y0 + 0.3, z, x + 0.25, y1 - 0.3, z + 1.6, P), "steel"));
  const near = d.nearY(y0, y1);
  const idlers: string[] = [];
  for (let x = x1 - 1; x > x0; x -= 1.5) idlers.push(seg([x, near, z + 1.75], [x, near, z + 2.2], P));
  const belt = solid(boxOf(x0, y0, z + 1.6, x1, y1, z + 2.4, P), "steel", lines(idlers.join(""), "sh-r") + lines(poly([[x0, y0 + 0.6, z + 2.4], [x1, y0 + 0.6, z + 2.4], [x1, y1 - 0.6, z + 2.4], [x0, y1 - 0.6, z + 2.4]], P, true), "sh-l"));
  const tower = solid(boxOf(x0 - 10, -13, z, x0, -3.8, z + 13, P), "steel", lines(seg([x0 - 10, d.nearY(-13, -3.8), z + 6.5], [x0, d.nearY(-13, -3.8), z + 6.5], P), "sh-l"));
  const roof = solid(boxOf(x0 - 9.4, -12.4, z + 13, x0 - 0.6, -4.4, z + 14.2, P), "steel");
  return [
    { box: [x0, x1, y0, y1, z, z + 2.4], html: legs.join("") + belt },
    { box: [x0 - 10, x0, -13, -3.8, z, z + 14.2], html: tower + roof },
  ];
}
