// The drawing's paint, and how its markup reaches a canvas. The scene is written as svg strings
// (scene.ts); here they are compiled once into Path2D fills and strokes in the materials below.
// The markup only uses absolute M/L/Z paths, circles, and groups or <use> placed by translate.

/**
 * Light falls from the upper left of the mirrored picture: s3 is the lit end of a part, s1 its
 * broadside (the face toward us, a step into shade) and carries a material's own colour; s2 and s0
 * cover the faces of curved parts turning between. t is the top; o, c, r and l are its lines.
 */
type Tone = "t" | "s3" | "s2" | "s1" | "s0" | "o" | "c" | "r" | "l";
type Material = { [K in Tone]?: string };

const MATERIALS: Record<string, Material> = {
  "sh-m-steel": { t: "#f8f7ef", s3: "#efeee4", s2: "#dedecf", s1: "#c9c9bb", s0: "#a6a799", o: "#252820", c: "rgba(37,40,32,0.32)" },
  "sh-m-concrete": { t: "#f3f1e5", s3: "#ebe9dc", s2: "#dcdacc", s1: "#c8c7b8", s0: "#adad9e", o: "#252820", c: "rgba(37,40,32,0.28)" },
  "sh-m-deck": { t: "#8e9085", s3: "#7d7f74", s2: "#6c6e64", s1: "#5c5f55", s0: "#4b4e44", o: "#252820", c: "rgba(247,245,236,0.18)" },
  "sh-m-hull": { t: "#74766b", s3: "#5b5e54", s2: "#4a4d43", s1: "#3d4037", s0: "#30332a", o: "#1b1d17", c: "rgba(247,245,236,0.16)" },
  "sh-m-dark": { t: "#5d6056", s3: "#575a50", s2: "#484b41", s1: "#3c3f36", s0: "#2f3229", o: "#1b1d17", c: "rgba(247,245,236,0.16)" },
  "sh-m-pile": { t: "#7d7f74", s3: "#6c6e64", s2: "#575a50", s1: "#46493f", s0: "#383b31", o: "#1b1d17", c: "rgba(247,245,236,0.14)" },
  "sh-m-rust": { t: "#d49a82", s3: "#c97c60", s2: "#bc694c", s1: "#b0573a", s0: "#944830", o: "#3a2117", c: "rgba(247,245,236,0.25)" },
  "sh-m-gold": { t: "#ddca92", s3: "#cfb675", s2: "#c1a35c", s1: "#b39346", s0: "#977b3a", o: "#3b3120", c: "rgba(247,245,236,0.3)" },
  "sh-m-pale": { t: "#f6f1d2", s3: "#f3edc8", s2: "#f0e9bf", s1: "#ece5b5", s0: "#d7d0a0", o: "#252820", c: "rgba(37,40,32,0.25)" },
  "sh-m-sea": { t: "#93aaa5", s3: "#7b9792", s2: "#65837d", s1: "#4f6f6a", s0: "#3f5a56", o: "#1b2321", c: "rgba(247,245,236,0.22)" },
  "sh-m-maroon": { t: "#9a5d4b", s3: "#864c3d", s2: "#733f32", s1: "#613428", s0: "#4c281f", o: "#241410", c: "rgba(247,245,236,0.18)" },
  "sh-m-tank": { t: "#fdfcf6", s3: "#f5f3e8", s2: "#e9e6d6", s1: "#dcd9c6", s0: "#c3c0ab", o: "#252820", c: "rgba(37,40,32,0.2)", l: "rgba(37,40,32,0.28)" },
  "sh-m-coal": { t: "#6f7168", s3: "#63655c", s2: "#57594f", s1: "#4b4d44", s0: "#3f4139", o: "#1b1d17", c: "rgba(247,245,236,0.12)" },
  // Cargo: the broadside (s1) shows each box's colour; ends catch the light.
  "sh-k-cream": { t: "#fdfcf6", s3: "#f7f5eb", s2: "#efecdf", s1: "#e5e2d1", s0: "#cdcab8", o: "#252820", c: "rgba(37,40,32,0.2)", r: "rgba(37,40,32,0.16)", l: "rgba(37,40,32,0.34)" },
  "sh-k-char": { t: "#6e7166", s3: "#5e6157", s2: "#50534a", s1: "#43463c", s0: "#34372e", o: "#1b1d17", c: "rgba(247,245,236,0.16)", r: "rgba(247,245,236,0.1)", l: "rgba(247,245,236,0.2)" },
  "sh-k-grey": { t: "#d4d4c7", s3: "#c7c8ba", s2: "#b6b7a9", s1: "#a3a496", s0: "#898a7e", o: "#252820", c: "rgba(37,40,32,0.2)", r: "rgba(37,40,32,0.16)", l: "rgba(37,40,32,0.3)" },
  "sh-k-gold": { t: "#dcc78f", s3: "#ceb473", s2: "#c0a25a", s1: "#b39346", s0: "#967b3a", o: "#2d2617", c: "rgba(247,245,236,0.28)", r: "rgba(37,40,32,0.16)", l: "rgba(37,40,32,0.32)" },
  "sh-k-pale": { t: "#f6f1d2", s3: "#f3edc7", s2: "#efe9be", s1: "#ece5b5", s0: "#d5ce9f", o: "#252820", c: "rgba(37,40,32,0.2)", r: "rgba(37,40,32,0.14)", l: "rgba(37,40,32,0.3)" },
  "sh-k-rust": { t: "#d39880", s3: "#c87b5f", s2: "#bc684b", s1: "#b0573a", s0: "#93482f", o: "#2f1b13", c: "rgba(247,245,236,0.25)", r: "rgba(37,40,32,0.18)", l: "rgba(37,40,32,0.34)" },
  "sh-k-sea": { t: "#93aaa5", s3: "#7b9792", s2: "#65837d", s1: "#4f6f6a", s0: "#3f5a56", o: "#1b2321", c: "rgba(247,245,236,0.22)", r: "rgba(247,245,236,0.12)", l: "rgba(247,245,236,0.22)" },
};

export const INK = "#252820";
export const BEACON = "#b0573a";

/** A tone of the part's material (with a fallback where a material may not set it), or a fixed colour. */
type Paint = { tone: Tone; or?: string } | string;

const FILLS: Record<string, Paint> = {
  "sh-f": { tone: "s2" },
  "sh-0": { tone: "s0" },
  "sh-1": { tone: "s1" },
  "sh-2": { tone: "s2" },
  "sh-3": { tone: "s3" },
  "sh-t": { tone: "t" },
  "sh-win": "#2d3028",
  "sh-beacon": BEACON,
};

/** Lines, with round caps and joins, at a width in css px whatever the drawing's size. */
const LINES: Record<string, [Paint, number]> = {
  "sh-o": [{ tone: "o" }, 0.7],
  "sh-c": [{ tone: "c" }, 0.6],
  "sh-l": [{ tone: "l", or: "rgba(37,40,32,0.38)" }, 0.5],
  "sh-r": [{ tone: "r", or: "rgba(37,40,32,0.18)" }, 0.5],
  "sh-k": ["rgba(37,40,32,0.2)", 0.5],
  "sh-hl": ["rgba(247,245,236,0.42)", 0.6],
  "sh-hw": ["rgba(247,245,236,0.1)", 0.5],
  "sh-rail": ["rgba(37,40,32,0.5)", 0.6],
  "sh-stay": ["#252820", 0.9],
  "sh-brace": ["#3d4037", 1.1],
  "sh-rope": ["rgba(37,40,32,0.75)", 0.5],
  "sh-moor": ["#3b3e35", 0.8],
};


export type Op = { path: Path2D; fill: string } | { path: Path2D; stroke: string; width: number };

export interface Shape {
  ops: Op[];
  /** Crane beacons, drawn apart because they flash. */
  beacons: Path2D[];
  /** Bounds of every point, in drawing units: x0, y0, x1, y1. */
  box: [number, number, number, number];
}

interface Tag {
  close: boolean;
  open: boolean;
  name: string;
  attrs: Record<string, string>;
}

function tagsOf(html: string): Tag[] {
  return Array.from(html.matchAll(/<(\/?)([a-z]+)([^>]*?)(\/?)>/g), (m) => ({
    close: m[1] === "/",
    open: m[1] !== "/" && m[4] !== "/",
    name: m[2]!,
    attrs: Object.fromEntries(Array.from(m[3]!.matchAll(/([\w-]+)="([^"]*)"/g), (a) => [a[1]!, a[2]!])),
  }));
}

export type Defs = Map<string, Tag[]>;

/** The shared drawings of a `<defs>` block, by id. */
export function defsOf(html: string): Defs {
  const defs: Defs = new Map();
  let depth = 0;
  let current: Tag[] | null = null;
  for (const tag of tagsOf(html)) {
    if (tag.close && --depth === 1) {
      current = null;
      continue;
    }
    if (current) current.push(tag);
    else if (tag.open && depth === 1 && tag.attrs.id) defs.set(tag.attrs.id, (current = []));
    if (tag.open) depth++;
  }
  return defs;
}

interface Place {
  material: Material | undefined;
  x: number;
  y: number;
}

/** Compiles drawing markup (which may `<use>` the defs) into canvas operations. */
export function compile(html: string, defs: Defs): Shape {
  const shape: Shape = { ops: [], beacons: [], box: [Infinity, Infinity, -Infinity, -Infinity] };
  walk(tagsOf(html), defs, shape, { material: undefined, x: 0, y: 0 });
  return shape;
}

function walk(tags: Tag[], defs: Defs, shape: Shape, at: Place) {
  const stack = [at];
  for (const tag of tags) {
    if (tag.close) {
      stack.pop();
      continue;
    }
    const { attrs } = tag;
    const parent = stack[stack.length - 1]!;
    const move = attrs.transform?.match(/translate\(([^ ,)]+)[ ,]+([^)]+)\)/);
    const here: Place = {
      material: MATERIALS[attrs.class ?? ""] ?? parent.material,
      x: parent.x + (move ? Number(move[1]) : 0),
      y: parent.y + (move ? Number(move[2]) : 0),
    };
    if (tag.name === "use") walk(defs.get(attrs.href?.slice(1) ?? "") ?? [], defs, shape, here);
    else if (tag.name === "path" && attrs.d) add(shape, attrs.class, here, pathOf(attrs.d, here, shape.box));
    else if (tag.name === "circle") {
      const [cx, cy, r] = [Number(attrs.cx) + here.x, Number(attrs.cy) + here.y, Number(attrs.r)];
      const path = new Path2D();
      path.arc(cx, cy, r, 0, Math.PI * 2);
      grow(shape.box, cx - r, cy - r);
      grow(shape.box, cx + r, cy + r);
      if (attrs.class === "sh-beacon") shape.beacons.push(path);
      else add(shape, attrs.class, here, path);
    }
    if (tag.open) stack.push(here);
  }
}

function add(shape: Shape, cls: string | undefined, at: Place, path: Path2D) {
  const resolve = (paint: Paint) => (typeof paint === "string" ? paint : (at.material?.[paint.tone] ?? paint.or));
  const fill = FILLS[cls ?? ""];
  if (fill) {
    const colour = resolve(fill);
    if (colour) shape.ops.push({ path, fill: colour });
    return;
  }
  const line = LINES[cls ?? ""];
  const colour = line && resolve(line[0]);
  if (colour) shape.ops.push({ path, stroke: colour, width: line[1] });
}

const grow = (box: Shape["box"], x: number, y: number) => {
  if (x < box[0]) box[0] = x;
  if (y < box[1]) box[1] = y;
  if (x > box[2]) box[2] = x;
  if (y > box[3]) box[3] = y;
};

/** An absolute M/L/Z path, moved by `at`, growing `box` to its points. */
function pathOf(d: string, at: { x: number; y: number }, box: Shape["box"]) {
  const path = new Path2D();
  for (const m of d.matchAll(/([MLZ])([^MLZ]*)/g)) {
    if (m[1] === "Z") {
      path.closePath();
      continue;
    }
    const [x, y] = m[2]!.trim().split(/[\s,]+/).map(Number);
    const px = x! + at.x;
    const py = y! + at.y;
    grow(box, px, py);
    if (m[1] === "M") path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  return path;
}

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Paints a shape under the context's transform; `unit` is css px per drawing unit, for line widths. */
export function paintOps(ctx: Ctx, ops: Op[], unit: number) {
  for (const op of ops) {
    if ("fill" in op) {
      ctx.fillStyle = op.fill;
      ctx.fill(op.path);
    } else {
      ctx.strokeStyle = op.stroke;
      ctx.lineWidth = op.width / unit;
      ctx.stroke(op.path);
    }
  }
}
