// Small signed-distance toolkit. Everything is a plain function of (x,y,z) in metres; negative is inside.
export type Sdf = (x: number, y: number, z: number) => number;
export type P3 = readonly [number, number, number];
export const { abs, min, max, sqrt, hypot, sin, cos, exp, PI, atan2, floor, pow } = Math;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const len = (x: number, y: number, z: number) => sqrt(x * x + y * y + z * z);
/** Smooth union / subtraction / intersection with a cubic blend of width k. */
export const smin = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * h * k * (1 / 6); };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const ssub = (a: number, b: number, k: number) => smax(a, -b, k);
/** Bump that is 1 at the centre and falls off smoothly; r is per-axis radius. */
export const bump = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, d = a * a + b * b + c * c; return d > 9 ? 0 : exp(-d); };

export const ellipsoid = (px: number, py: number, pz: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
  const x = px - cx, y = py - cy, z = pz - cz, k0 = len(x / rx, y / ry, z / rz), k1 = len(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
/** Capsule with a radius at each end. */
export const cone = (px: number, py: number, pz: number, a: P3, b: P3, ra: number, rb: number) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], x = px - a[0], y = py - a[1], z = pz - a[2];
  const h = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz));
  return len(x - bx * h, y - by * h, z - bz * h) - (ra + (rb - ra) * h);
};
export const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r = 0) => {
  const a = abs(x) - hx + r, b = abs(y) - hy + r, c = abs(z) - hz + r;
  return len(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r;
};
export const torus = (x: number, y: number, z: number, R: number, r: number) => hypot(hypot(x, z) - R, y) - r;

/** Tapered tube along a polyline; radius per point, optional flattening. Returns distance and the parameter along it. */
export interface Tube { pts: P3[]; r: number[]; lo: P3; hi: P3 }
export const tube = (pts: P3[], r: number[] | number): Tube => {
  const rr = typeof r === 'number' ? pts.map(() => r) : r.length === pts.length ? r : pts.map((_, i) => { const t = (i / (pts.length - 1)) * (r.length - 1), j = min(floor(t), r.length - 2); return lerp(r[j], r[j + 1], t - j); });
  const m = max(...rr), lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], p[i] - m); hi[i] = max(hi[i], p[i] + m); }
  return { pts, r: rr, lo: lo as unknown as P3, hi: hi as unknown as P3 };
};
export const boxDist = (x: number, y: number, z: number, lo: P3, hi: P3) => len(max(lo[0] - x, 0, x - hi[0]), max(lo[1] - y, 0, y - hi[1]), max(lo[2] - z, 0, z - hi[2]));
export const tubeD = (x: number, y: number, z: number, t: Tube, bail = 1e9) => {
  if (bail < 1e9) { const b = boxDist(x, y, z, t.lo, t.hi); if (b > bail) return b; }
  let d = 1e9; for (let i = 0; i < t.pts.length - 1; i++) { const v = cone(x, y, z, t.pts[i], t.pts[i + 1], t.r[i], t.r[i + 1]); if (v < d) d = v; }
  return d;
};
/** Catmull-Rom through the points. */
export const curve = (p: P3[], n = 12): P3[] => {
  const out: P3[] = [], m = p.length - 1;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * m, k = min(floor(t), m - 1), f = t - k, a = p[max(k - 1, 0)], b = p[k], c = p[k + 1], d = p[min(k + 2, m)];
    out.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f)) as unknown as P3);
  }
  return out;
};
/** Mirror a left-side sdf on to both sides. */
export const mirror = (f: Sdf): Sdf => (x, y, z) => f(abs(x), y, z);

/** Cheap value noise for folds and cloth unevenness. */
const h3 = (x: number, y: number, z: number) => { let n = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
export const noise = (x: number, y: number, z: number) => {
  const X = floor(x), Y = floor(y), Z = floor(z), s = (t: number) => t * t * (3 - 2 * t), u = s(x - X), v = s(y - Y), w = s(z - Z);
  const e = (k: number) => lerp(lerp(h3(X, Y, Z + k), h3(X + 1, Y, Z + k), u), lerp(h3(X, Y + 1, Z + k), h3(X + 1, Y + 1, Z + k), u), v);
  return lerp(e(0), e(1), w) * 2 - 1;
};
export const rngOf = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
