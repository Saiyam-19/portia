// Berthwise mark: an anchor laid on its side, drawn as a B.
// Origin where the stem crosses the waist; x right, y down. Everything mirrors about y = 0.
//
// Bow:   the Lamé curve |(x + a)/A|^2.5 + |y/H|^2.5 = 1, centred on the ring and the fluke tips.
// Bowls: one quintic each, G2 at both ends — leaves the crossbar at the stem with zero curvature,
//        meets the bow with the bow's own tangent and curvature — shaped for minimum ∫(dκ/ds)² ds
//        with its widest point held 1.5 strokes inside the crown.
// Output: cubic G2 Hermite pieces that copy position, tangent and curvature at every knot, so the
//         drawn curves stay curvature-continuous; the bow has a knot exactly at each touch point.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { makeQuintic, bez, hermiteG2 } from "./quintic.mjs";

// Run from anywhere: `node scripts/logo/gen.mjs`. Writes every logo asset from this one construction.
const root = fileURLToPath(new URL("../../", import.meta.url));
const out = (p) => root + p;

const n = 2.5;
const w = 16;                  // the one stroke weight
const A = 240, H = 180;        // bow: half a 4:3 Lamé curve
const a = 105;                 // ring centre and fluke tips sit 7A/16 left of the stem
const R = A - a;               // crown, on the waist line
const ring = 26;               // ring centreline radius
const head = 72;               // fluke height; equilateral, side 2·head/√3
const Xmax = R - 1.5 * w;      // bowls' widest point

const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
const sub = (u, v) => [u[0] - v[0], u[1] - v[1]];
const bow = {
  at: (t) => { const c = Math.cos(t), s = Math.sin(t); return [-a + A * Math.sign(c) * Math.abs(c) ** (2 / n), H * Math.sign(s) * Math.abs(s) ** (2 / n)]; },
  F: (x, y) => Math.abs((x + a) / A) ** n + Math.abs(y / H) ** n,
};

// --- bowls -------------------------------------------------------------------------------------
const Q = makeQuintic({ bow, Xmax, XW_MIN: 0, FIX_XW: true });
let sol = null;
for (const tb of [-1.0, -0.8, -0.6]) for (const s of [30, 50]) {
  const r = Q.solve([0, s, s, s, s / 2, tb]);
  if (!sol || r.f < sol.f) sol = r;
}
const tb = sol.x[5];
const bowl = bez(sol.P);
const T = sol.P[5];

// --- curve data (point, unit tangent, signed curvature) along increasing parameter ---------------
function bowData(t) {
  const h = 1e-5, p0 = bow.at(t - h), p1 = bow.at(t), p2 = bow.at(t + h);
  const d = sub(p2, p0), l = Math.hypot(...d);
  const k = (2 * cross(sub(p1, p0), sub(p2, p1))) / (Math.hypot(...sub(p1, p0)) * Math.hypot(...sub(p2, p1)) * l);
  return { P: p1, d: [d[0] / l, d[1] / l], k };
}
const bowlData = (t) => ({ P: bowl.at(t), d: bowl.tan(t), k: bowl.kappa(t) });
const mirror = (fn) => (t) => { const { P, d, k } = fn(t); return { P: [P[0], -P[1]], d: [d[0], -d[1]], k: -k }; };
const reverse = (fn) => (t) => { const { P, d, k } = fn(t); return { P, d: [-d[0], -d[1]], k: -k }; };

let maxErr = 0;
function chain(fn, knots, move = true) {
  let s = "";
  for (let i = 0; i < knots.length - 1; i++) {
    const t0 = knots[i], t1 = knots[i + 1], A0 = fn(t0), A1 = fn(t1);
    const fit = hermiteG2(A0.P, A0.d, A0.k, A1.P, A1.d, A1.k, fn((t0 + t1) / 2).P);
    if (!fit) throw new Error(`no G2 piece on [${t0}, ${t1}]`);
    const C = bez(fit.seg), poly = Array.from({ length: 801 }, (_, j) => C.at(j / 800));
    for (let j = 0; j <= 60; j++) {
      const p = fn(t0 + ((t1 - t0) * j) / 60).P;
      maxErr = Math.max(maxErr, Math.min(...poly.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))));
    }
    if (i === 0 && move) s += `M${P(fit.seg[0])}`;
    s += `C${P(fit.seg[1])} ${P(fit.seg[2])} ${P(fit.seg[3])}`;
  }
  return s;
}
const lin = (t0, t1, k) => Array.from({ length: k + 1 }, (_, i) => t0 + ((t1 - t0) * i) / k);
const f = (v) => +v.toFixed(2);
const P = ([x, y]) => `${f(x)} ${f(y)}`;

// --- pieces ------------------------------------------------------------------------------------
const side = (2 * head) / Math.sqrt(3);
const tStart = Math.acos(((head / 3) / A) ** (n / 2));         // bow stroke starts under the fluke's centroid
const stemY = H * (1 - (a / A) ** n) ** (1 / n);               // stem ends on the bow centreline
const BS = 4, LS = 6;                                          // spans: bow per stretch, bowl
const bowKnots = [...lin(-tStart, tb, BS), ...lin(tb, 0, BS).slice(1), ...lin(0, -tb, BS).slice(1), ...lin(-tb, tStart, BS).slice(1)];
const bowD = chain(bowData, bowKnots);
const bowlKnots = lin(0, 1, LS);
const bowlU = chain(bowlData, bowlKnots);
const bowlL = chain(mirror(bowlData), bowlKnots);
const crescent =
  chain(bowData, [...lin(tb, 0, BS), ...lin(0, -tb, BS).slice(1)]) +
  chain(reverse(mirror(bowlData)), bowlKnots.map((t) => 1 - t), false) +
  chain(bowlData, bowlKnots, false) + "Z";
const fluke = (s) => `M${P([-a, s * H])}L${P([-a + head, s * H - side / 2])}L${P([-a + head, s * H + side / 2])}Z`;

// Tight box: ring on the left, bow's outer edge on the right, fluke tips top and bottom.
const minX = -a - ring - w / 2, maxX = R + w / 2, minY = -H - side / 2;
const vb = [minX, minY, maxX - minX, -2 * minY].map(f).join(" ");
const lines = `M0 ${f(-stemY)}V${f(stemY)}M${-a + ring} 0H${R}`;
const solid = crescent + fluke(-1) + fluke(1);
const markErr = maxErr;

const svgMark = (color) => `<g fill="none" stroke="${color}" stroke-width="${w}"><path d="${bowD}"/><path d="${lines}"/><circle cx="${-a}" cy="0" r="${ring}"/><path d="${bowlU}${bowlL}"/></g><path fill="${color}" d="${solid}"/>`;

// Master copy, for light backgrounds.
writeFileSync(out("public/berthwise-logo.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><title>Berthwise</title>${svgMark("#252820")}</svg>\n`);

// Favicon: square, follows the system theme.
const side2 = -2 * minY, cx = (minX + maxX) / 2;
const square = [cx - side2 / 2, minY, side2, side2].map(f).join(" ");
writeFileSync(out("src/app/icon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${square}"><style>svg{color:#252820}@media (prefers-color-scheme:dark){svg{color:#f7f5ec}}</style>${svgMark("currentColor")}</svg>\n`);

// Apple touch icon: opaque, charcoal on paper, mark at 2/3 of the tile.
const tile = side2 * 1.5;
const appleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="${[cx - tile / 2, -tile / 2, tile, tile].map(f).join(" ")}"><rect x="${f(cx - tile / 2)}" y="${f(-tile / 2)}" width="${f(tile)}" height="${f(tile)}" fill="#f7f5ec"/>${svgMark("#252820")}</svg>`;
await sharp(Buffer.from(appleSvg), { density: 300 }).resize(180, 180).png().toFile(out("src/app/apple-icon.png"));

// The React mark: one colour, follows the text colour of wherever it sits.
writeFileSync(out("src/components/landing/Logo.tsx"), `import type { ComponentProps } from "react";

// Generated by scripts/logo/gen.mjs. Edit the generator, not this file.

/**
 * The Berthwise mark: an anchor on its side, drawn as a B. It is one colour and follows \`color\`,
 * so the text colour of the surface it sits on picks the right version for light or dark.
 * Size it by height; the width follows the ${f((maxX - minX) / (-2 * minY))} aspect ratio.
 */
export function LogoMark(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="${vb}" {...props}>
      <g fill="none" stroke="currentColor" strokeWidth={${w}}>
        <path d="${bowD}" />
        <path d="${lines}" />
        <circle cx={${-a}} cy={0} r={${ring}} />
        <path d="${bowlU}${bowlL}" />
      </g>
      <path fill="currentColor" d="${solid}" />
    </svg>
  );
}
`);

// --- construction: axes, touch points, quintic control polygons, curvature combs ------------------
const comb = (fn, t0, t1, k, scale) => {
  let teeth = "", tips = [];
  for (const t of lin(t0, t1, k)) {
    const { P: p, d, k: kk } = fn(t), nrm = [-d[1], d[0]], q = [p[0] - nrm[0] * kk * scale, p[1] - nrm[1] * kk * scale];
    teeth += `M${P(p)}L${P(q)}`; tips.push(q);
  }
  return `<path d="${teeth}" stroke-width=".5"/><path d="M${tips.map(P).join("L")}"/>`;
};
const SC = 1500;
const poly = (pts) => `<path d="M${pts.map(P).join("L")}" stroke-dasharray="3 3"/>${pts.map((p) => `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="2"/>`).join("")}`;
const guides = `<g fill="none" stroke="#e5484d" stroke-width="1">
    <path d="M${-a} ${minY}V${-minY}M${minX} 0H${maxX}M0 ${minY}V${-minY}"/>
    ${poly(sol.P)}${poly(sol.P.map(([x, y]) => [x, -y]))}
    ${comb(bowlData, 0, 1, 40, SC)}${comb(mirror(bowlData), 0, 1, 40, SC)}
    ${comb(bowData, -tStart, tStart, 80, SC)}
    <circle cx="${f(T[0])}" cy="${f(T[1])}" r="3" fill="#e5484d"/><circle cx="${f(T[0])}" cy="${f(-T[1])}" r="3" fill="#e5484d"/>
  </g>`;

writeFileSync(out("scripts/logo/construction.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${svgMark("#000")}${guides}</svg>\n`);
const ks = Array.from({ length: 11 }, (_, i) => f(1 / Math.abs(bowl.kappa(i / 10) || 1e-12)));
console.log(JSON.stringify({ touch: P(T), bowlRadii: ks, widest: f(sol.maxX), markErr: +markErr.toExponential(2), vb }));
