// G2 bowl as one quintic Bézier: waist (on the crossbar, κ = 0) → bow (bow tangent and κ).
// Free shape is chosen for minimum ∫(dκ/ds)² ds with the widest point held at Xmax.
const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
const sub = (u, v) => [u[0] - v[0], u[1] - v[1]];
export function bez(P) {
  const deg = P.length - 1;
  const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
  const ev = (Q, t) => { const m = Q.length - 1; return [0, 1].map((j) => Q.reduce((s, q, i) => s + binom(m, i) * (1 - t) ** (m - i) * t ** i * q[j], 0)); };
  const D1 = P.slice(1).map((p, i) => sub(p, P[i]).map((v) => v * deg));
  const D2 = D1.slice(1).map((p, i) => sub(p, D1[i]).map((v) => v * (deg - 1)));
  const at = (t) => ev(P, t), d1 = (t) => ev(D1, t), d2 = (t) => ev(D2, t);
  const kappa = (t) => { const v = d1(t); return cross(v, d2(t)) / Math.hypot(...v) ** 3; };
  const tan = (t) => { const v = d1(t), l = Math.hypot(...v); return [v[0] / l, v[1] / l]; };
  return { at, d1, d2, kappa, tan };
}
export function makeQuintic({ bow, Xmax, XW_MIN = 0, FIX_XW = false }) {
  function bowAt(tb) {
    const h = 1e-4, p0 = bow.at(tb + h), p1 = bow.at(tb), p2 = bow.at(tb - h);
    const d = sub(p2, p0), l = Math.hypot(...d);
    const k = (2 * cross(sub(p1, p0), sub(p2, p1))) / (Math.hypot(...sub(p1, p0)) * Math.hypot(...sub(p2, p1)) * l);
    return { P: p1, u: [d[0] / l, d[1] / l], k };
  }
  function controls([xw, a1, a2, d, e, tb]) {
    const { P: T, u, k } = bowAt(tb), nrm = [-u[1], u[0]], ep = 1.25 * k * d * d;
    const P4 = [T[0] - d * u[0], T[1] - d * u[1]];
    return [[xw, 0], [xw + a1, 0], [xw + a1 + a2, 0], [P4[0] - e * u[0] + ep * nrm[0], P4[1] - e * u[1] + ep * nrm[1]], P4, T];
  }
  function score(x) {
    if (FIX_XW) x = [XW_MIN, ...x.slice(1)];
    const [xw, a1, a2, d, e, tb] = x;
    if (xw < XW_MIN || a1 <= 0 || a2 <= 0 || d <= 0 || e <= -d || tb < -1.45 || tb > -0.2) return { f: 1e9 };
    const P = controls(x), B = bez(P), N = 400;
    let E = 0, prevK = B.kappa(0), prevY = 0, maxX = -Infinity, bad = 0, peaks = 0, prevDk = 0;
    for (let i = 1; i <= N; i++) {
      const t = i / N, k = B.kappa(t), v = Math.hypot(...B.d1(t)), p = B.at(t);
      const dk = (k - prevK) * N; E += (dk * dk) / v / N;
      if (i > 1 && Math.sign(dk) !== Math.sign(prevDk) && Math.abs(dk) > 1e-6) peaks++;
      prevDk = dk; prevK = k;
      if (k > 1e-9) bad += k * 1e3;                         // must always turn the same way
      if (p[1] > prevY + 1e-9) bad += (p[1] - prevY) * 10;  // keeps rising from the waist
      prevY = p[1];
      maxX = Math.max(maxX, p[0]);
      if (t < 0.99) { const F = bow.F(...p); if (F > 1 - 1e-6) bad += (F - 1 + 1e-6) * 1e4; }
    }
    const f = E * 1e6 + bad + (maxX - Xmax) ** 2 * 10 + Math.max(0, peaks - 1) * 5;
    return { f, E, maxX, peaks, P };
  }
  function solve(start, steps = [6, 10, 10, 10, 10, 0.06]) {
    const f = (x) => score(x).f;
    const dim = start.length;
    let S = [start, ...start.map((_, i) => start.map((v, j) => (i === j ? v + steps[i] : v)))].map((x) => [x, f(x)]);
    for (let it = 0; it < 4000; it++) {
      S.sort((p, q) => p[1] - q[1]);
      const cen = start.map((_, j) => S.slice(0, dim).reduce((s, p) => s + p[0][j], 0) / dim);
      const worst = S[dim], go = (s) => { const x = cen.map((c, j) => c + s * (worst[0][j] - c)); return [x, f(x)]; };
      const r = go(-1);
      if (r[1] < S[0][1]) { const ex = go(-2); S[dim] = ex[1] < r[1] ? ex : r; }
      else if (r[1] < S[dim - 1][1]) S[dim] = r;
      else { const c = go(0.5); if (c[1] < worst[1]) S[dim] = c; else S = S.map((p, i) => (i ? ((x) => [x, f(x)])(p[0].map((v, j) => S[0][0][j] + 0.5 * (v - S[0][0][j]))) : p)); }
    }
    S.sort((p, q) => p[1] - q[1]);
    return { x: S[0][0], ...score(S[0][0]) };
  }
  return { solve, score, controls, bowAt };
}

// Cubic G2 Hermite through two curve samples (positions, unit tangents, curvatures).
export function hermiteG2(P0, d0, k0, P3, d3, k3, ref) {
  const D = sub(P3, P0), c = cross(d0, d3), e0 = cross(d0, D), e3 = cross(d3, D), L = Math.hypot(...D);
  const betaOf = (al) => (e0 - 1.5 * k0 * al * al) / c;
  const g = (al) => { const be = betaOf(al); return 1.5 * k3 * be * be + e3 + al * c; };
  let best = null, prev = g(1e-9);
  for (let i = 1; i <= 2000; i++) {
    const al = (i / 2000) * L, v = g(al);
    if (Math.sign(v) !== Math.sign(prev)) {
      let lo = al - L / 2000, hi = al;
      for (let j = 0; j < 80; j++) { const mid = (lo + hi) / 2; if (Math.sign(g(mid)) === Math.sign(g(lo))) lo = mid; else hi = mid; }
      const a = (lo + hi) / 2, b = betaOf(a);
      if (b > 0) {
        const seg = [P0, [P0[0] + a * d0[0], P0[1] + a * d0[1]], [P3[0] - b * d3[0], P3[1] - b * d3[1]], P3];
        const mid = bez(seg).at(0.5), err = Math.hypot(mid[0] - ref[0], mid[1] - ref[1]);
        if (!best || err < best.err) best = { seg, err };
      }
    }
    prev = v;
  }
  return best;
}
