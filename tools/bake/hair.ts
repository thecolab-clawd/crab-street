// Hair as sculpted locks: each is a tapered ribbon swept along a path that is combed over the skull and then falls.
import { type P3, type Sdf, abs, boxDist, clamp, cos, curve, floor, hypot, len, lerp, max, min, noise, rngOf, sin, smax, smin, sstep, PI, exp } from './sdf.ts';
import { arm, cranium, neck, torso } from './body.ts';
import type { Piece } from './mesh.ts';
import { B, MAT } from '../../client/chars/rig.ts';
import type { W } from './weights.ts';

export const C: P3 = [0, 1.69, -0.02];
export const nrm = (a: P3): P3 => { const l = len(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mad = (a: P3, b: P3, s: number): P3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const skullN = (p: P3): P3 => { const e = 0.002; return nrm([cranium(p[0] + e, p[1], p[2]) - cranium(p[0] - e, p[1], p[2]), cranium(p[0], p[1] + e, p[2]) - cranium(p[0], p[1] - e, p[2]), cranium(p[0], p[1], p[2] + e) - cranium(p[0], p[1], p[2] - e)]); };
/** Point on the scalp by direction: az 0 = face, +PI/2 = their left; el 0 = ear height, PI/2 = crown. */
export const scalp = (az: number, el: number): P3 => { const d: P3 = [sin(az) * cos(el), sin(el), cos(az) * cos(el)]; let t = 0.16; for (let i = 0; i < 24; i++) t -= cranium(C[0] + d[0] * t, C[1] + d[1] * t, C[2] + d[2] * t) * 0.8; return mad(C, d, t); };
/** Hair edge height; must match hairline() in material.ts. */
export const hairline = (x: number, z: number) => { let l = lerp(1.746 - 1.8 * x * x, 1.672, sstep(0.078, 0.036, z)); l = lerp(l, 1.634, sstep(0.036, 0.014, z) * sstep(-0.006, 0.01, z)); return lerp(l, 1.566, sstep(-0.012, -0.05, z)); };
/** Thin cap that grows out of the hairline: hides the scalp between locks. */
export const cap = (h: number, rough = 0.0015, rise = 0.03): Sdf => (x, y, z) => {
  const e = y - hairline(x, z) - 0.002 * noise(x * 260, y * 60, z * 260); if (y < 1.52) return 0.05 + (1.52 - y);
  const g = sstep(-0.004, rise, e), d = cranium(x, y, z) - (h + 0.0025) * g + 0.0025 - rough * (noise(x * 170, y * 170, z * 170) + 0.6 * noise(x * 330, y * 330, z * 330)) * g; return max(d, -0.0035 - e, abs(x) > 0.098 && z > -0.03 && z < 0.026 ? (1.677 - y) * 0.8 : -1); // never continues under the face, or it shows in the eye sockets
};

export interface Lock { p: P3[]; n: P3[]; w: number[]; t: number[]; lo: P3; hi: P3; id: number; ridge: number }
/** w, t: half width and half thickness along the lock. */
export const lock = (p: P3[], n: P3[], w: number[], t: number[], id: number, ridge = 0): Lock => {
  const m = max(...w, ...t), lo = [9, 9, 9], hi = [-9, -9, -9]; for (const q of p) for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], q[i] - m); hi[i] = max(hi[i], q[i] + m); }
  return { p, n, w, t, lo: lo as unknown as P3, hi: hi as unknown as P3, id, ridge };
};
const ctx = { s: 0, a: 0, u: 0 };
const lockD = (l: Lock, x: number, y: number, z: number, i: number) => {
  let best = 1e9, bs = 0, ba = 0; const m = l.p.length - 1;
  {
    const a = l.p[i], b = l.p[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], X = x - a[0], Y = y - a[1], Z = z - a[2], h = clamp((X * bx + Y * by + Z * bz) / (bx * bx + by * by + bz * bz + 1e-12));
    const ox = X - bx * h, oy = Y - by * h, oz = Z - bz * h, n0 = l.n[i], n1 = l.n[i + 1], nx = lerp(n0[0], n1[0], h), ny = lerp(n0[1], n1[1], h), nz = lerp(n0[2], n1[2], h), o = ox * nx + oy * ny + oz * nz, r2 = ox * ox + oy * oy + oz * oz, s = Math.sqrt(max(0, r2 - o * o));
    const w = lerp(l.w[i], l.w[i + 1], h), t = lerp(l.t[i], l.t[i + 1], h), k = hypot(s / w, o / t), d = (k - 1) * min(w, t) * (k > 1 ? 1 : 0.9);
    if (d < best) { best = d; ba = (i + h) / m; const sx = by * nz - bz * ny, sy = bz * nx - bx * nz, sz = bx * ny - by * nx; bs = (sx * ox + sy * oy + sz * oz > 0 ? 1 : -1) * min(1, s / w); }
  }
  ctx.a = ba; ctx.s = bs; return l.ridge ? best + l.ridge * (0.5 + 0.5 * cos(bs * PI * 2.6)) * sin(min(1, ba * 1.4) * PI * 0.8) : best;
};
/** Uniform grid of lock segments, so a sample only looks at its neighbours. Beyond GR the field just reports "at least GR away". */
const GR = 0.013, GC = 0.013;
const grids = new WeakMap<Lock[], { get: (x: number, y: number, z: number) => Int32Array | undefined }>();
const gridOf = (ls: Lock[]) => {
  let g = grids.get(ls); if (g) return g; const m = new Map<number, number[]>(), key = (i: number, j: number, k: number) => (i + 256) + 512 * ((j + 256) + 512 * (k + 256));
  ls.forEach((l, li) => { for (let i = 0; i < l.p.length - 1; i++) { const r = max(l.w[i], l.w[i + 1], l.t[i], l.t[i + 1]) + GR, lo = [0, 1, 2].map(k => floor((min(l.p[i][k], l.p[i + 1][k]) - r) / GC)), hi = [0, 1, 2].map(k => floor((max(l.p[i][k], l.p[i + 1][k]) + r) / GC)); for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const q = key(a, b, c); let e = m.get(q); if (!e) m.set(q, e = []); e.push(li * 64 + i); } } });
  const f = new Map<number, Int32Array>(); for (const [k, v] of m) f.set(k, Int32Array.from(v)); g = { get: (x, y, z) => f.get(key(floor(x / GC), floor(y / GC), floor(z / GC))) }; grids.set(ls, g); return g;
};
export const locksD = (ls: Lock[], k: number): Sdf => { const g = gridOf(ls); return (x, y, z) => {
  const c = g.get(x, y, z); let d = GR; if (!c) return d; let cur = -1, v = 1e9;
  for (let i = 0; i <= c.length; i++) { const li = i < c.length ? c[i] >> 6 : -2; if (li !== cur) { if (cur >= 0 && v < d + k) d = k > 0 ? smin(d, v, k) : min(d, v); cur = li; v = 1e9; if (li < 0) break; } const q = lockD(ls[li], x, y, z, c[i] & 63); if (q < v) v = q; }
  return d; }; };
type V = [number, number, number];
export const lockPaint = (ls: Lock[], base = 0.35) => { const g = gridOf(ls); return (x: number, y: number, z: number): V => { let d = 1e9, r: V = [0.5, base, tri(Math.atan2(x, z + 0.02) * 9)]; const c = g.get(x, y, z); if (c) for (const e of c) { const l = ls[e >> 6], v = lockD(l, x, y, z, e & 63); if (v < d && v < 0.006) { d = v; r = [(l.id * 0.618034) % 1, ctx.a, ctx.s * 0.5 + 0.5]; } } return r; }; };
/** Continuous zigzag 0..1: lets strand texture repeat over a cap without a seam. */
export const tri = (v: number) => abs((((v / 2) % 1) + 1) % 1 * 2 - 1);
/** Strand direction from the nearest lock, or from the style's own flow where only the cap shows. */
export const lockFlow = (ls: Lock[], rest: (x: number, y: number, z: number) => P3) => { const g = gridOf(ls); return (x: number, y: number, z: number): P3 => { let d = 1e9, r: P3 | null = null; const c = g.get(x, y, z); if (c) for (const e of c) { const l = ls[e >> 6], i = e & 63, v = lockD(l, x, y, z, i); if (v < d && v < 0.006) { d = v; r = nrm([l.p[i + 1][0] - l.p[i][0], l.p[i + 1][1] - l.p[i][1], l.p[i + 1][2] - l.p[i][2]]); } } return r ?? rest(x, y, z); }; };
/** Lays a wish direction on to the skull at this point. */
export const lay = (p: P3, e: P3): P3 => { const n = skullN(p), k = dot(n, e); return nrm(mad(e, n, -k)); };
/** How solid the hair is here: melts away at the hairline instead of ending in a step. */
export const edge = (x: number, y: number, z: number, soft = 0.011) => (cranium(x, y, z) > 0.012 ? 1 : sstep(-0.001, soft, y - hairline(x, z)));
/** Clump id and edge softness share a channel: under a quarter is fading edge, the rest is id. */
export const soften = (p: V, cov: number): V => [cov < 0.995 ? 0.25 * clamp(cov) : 0.25 + 0.75 * p[0], p[1], p[2]];

export interface Comb { len: number; n?: number; w: number; t: number; lift: number; liftEnd?: number; flow: (p: P3, t: number) => P3; root?: number; tip?: number; fall?: number; curl?: [number, number]; stick?: boolean; ridge?: number; spike?: boolean }
/** Grows a lock from a root, sliding over the skull (and clear of the shoulders) as it goes. */
export function comb(root: P3, c: Comb, id: number, rnd: () => number): Lock {
  const n = c.n ?? 8, st = c.len / n, p: P3[] = [mad(root, skullN(root), -0.004)], N: P3[] = [skullN(root)]; let q = root, d: P3 | null = null; const ph = rnd() * 6.3;
  for (let i = 1; i <= n; i++) {
    const t = i / n, nn = skullN(q); let f = nrm(c.flow(q, t)); if (d) f = nrm([lerp(d[0], f[0], 0.55), lerp(d[1], f[1], 0.55), lerp(d[2], f[2], 0.55)]); d = f; q = mad(q, f, st);
    const want = lerp(c.lift, c.liftEnd ?? c.lift, t) * sstep(0, 0.35, t), cd = cranium(...q); if (cd < want) q = mad(q, skullN(q), want - cd); else if (c.stick && q[1] > 1.665) q = mad(q, skullN(q), (want - cd) * 0.92); // lies on the head until it can fall
    for (let k = 0; k < 2; k++) { const solid = (x: number, y: number, z: number) => min(neck(x, y, z), torso(x, y, z), abs(x) > 0.08 ? arm(abs(x), y, z) : 1), b = solid(...q), room = lerp(0.022, 0.044, sstep(1.52, 1.46, q[1])); if (b < room && q[1] < 1.56) { const e = 0.004, g = nrm([solid(q[0] + e, q[1], q[2]) - solid(q[0] - e, q[1], q[2]), 0.2 * e, solid(q[0], q[1], q[2] + e) - solid(q[0], q[1], q[2] - e)]); q = mad(q, g, room - b); } }
    let v = q; if (c.curl) { const [r, turns] = c.curl, a = ph + t * turns * 2 * PI, sd = nrm(cross(f, nn)); v = mad(mad(q, sd, r * cos(a) * sstep(0, 0.3, t)), nn, r * sin(a) * sstep(0, 0.3, t)); }
    p.push(v); const away = nrm([q[0] - 0, 0.0001, q[2] + 0.02]); N.push(cd > 0.05 || q[1] < 1.6 ? nrm([lerp(nn[0], away[0], 0.8), lerp(nn[1], 0, 0.8), lerp(nn[2], away[2], 0.8)]) : nn);
  }
  const prof = (v: number, t: number) => c.spike ? v * lerp(1, 0.03, t ** 1.15) : v * lerp(c.root ?? 0.65, 1, sstep(0, 0.35, t)) * lerp(1, c.tip ?? 0.12, sstep(0.5, 1, t) ** 1.2);
  return lock(p, N, p.map((_, i) => max(0.0012, prof(c.w, i / n))), p.map((_, i) => max(0.0012, prof(c.t, i / n))), id, c.ridge ?? 0);
}
/** Evenly scattered roots (golden spiral) filtered by a mask. */
export const roots = (n: number, ok: (p: P3, az: number, el: number) => boolean, jit = 0, rnd = rngOf(5)) => { const o: P3[] = []; for (let i = 0; i < n; i++) { const el = Math.asin(1 - (i + 0.5) / n * 1.62), az = ((i * 2.399963 + jit * (rnd() - 0.5)) % (2 * PI)) - PI, p = scalp(az, el); if (ok(p, az, el)) o.push(p); } return o; };
export const above = (p: P3, m = 0.004) => p[1] > hairline(p[0], p[2]) + m && !(abs(p[0]) > 0.09 && p[2] > -0.03 && p[2] < 0.026 && p[1] < 1.682);
/** Three-strand plait along a path: bulges alternate side to side. */
export const plait = (path: P3[], r: number[], pitch: number): { d: Sdf; paint: (x: number, y: number, z: number) => [number, number, number] } => {
  const seg = path.slice(1).map((b, i) => len(b[0] - path[i][0], b[1] - path[i][1], b[2] - path[i][2])), cum = [0]; seg.forEach(s => cum.push(cum[cum.length - 1] + s)); const L = cum[cum.length - 1], m = max(...r) * 1.4, lo = [0, 1, 2].map(k => min(...path.map(p => p[k])) - m) as unknown as P3, hi = [0, 1, 2].map(k => max(...path.map(p => p[k])) + m) as unknown as P3; let A = 0, S = 0;
  const d: Sdf = (x, y, z) => {
    const bd = boxDist(x, y, z, lo, hi); if (bd > 0.03) return bd; let best = 1e9;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], t = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), X: P3 = [x - a[0], y - a[1], z - a[2]], h = clamp(dot(X, t), 0, seg[i]), al = cum[i] + h, u = al / L, ox = X[0] - t[0] * h, oy = X[1] - t[1] * h, oz = X[2] - t[2] * h, away = nrm([a[0] * 0.5, 0.15, a[2] + 0.02]), sd = nrm(cross(t, away)), up = cross(sd, t), s = ox * sd[0] + oy * sd[1] + oz * sd[2], o = ox * up[0] + oy * up[1] + oz * up[2];
      const R = lerp(r[min(r.length - 2, floor(u * (r.length - 1)))], r[min(r.length - 1, floor(u * (r.length - 1)) + 1)], (u * (r.length - 1)) % 1), sg = s > 0 ? 0 : 0.5, v = hypot(max(0, abs(s) - R * 0.42), o * 1.15) - R * 0.78, chev = ((al / pitch + sg - (abs(s) / R) * 0.55) % 1 + 1) % 1, dd = hypot(v < 0 ? v : v, al - cum[i] - dot(X, t)) * (v < 0 && h > 0 && h < seg[i] ? -1 : 1) - R * 0.36 * (Math.sqrt(abs(sin(chev * PI))) - 0.45) + R * 0.2 * exp(-((s / (R * 0.16)) ** 2));
      if (dd < best) { best = dd; A = u; S = (s / R) * 0.5 + 0.5 + chev * 0.35; }
    }
    return best * 0.8;
  };
  return { d, paint: (x, y, z) => { d(x, y, z); return [floor(A * 14) * 0.37 % 1, A, clamp(S)]; } };
};
/** Hair follows the head; whatever hangs hands over to three spring bones at the back and one each side. */
export const hairW = (x: number, y: number, z: number): W => {
  const off = cranium(x, y, z), free = max(sstep(1.585, 1.5, y), sstep(0.03, 0.1, off) * sstep(1.72, 1.6, y)); if (free <= 0) return [[B.head, 1]];
  const side = sstep(0.045, 0.1, abs(x)) * sstep(-0.09, -0.03, z), s = x > 0 ? 'hairL' : 'hairR', b2 = sstep(1.52, 1.42, y), b3 = sstep(1.4, 1.28, y);
  return [[B.head, 1 - free], [B[s], free * side], [B.hairB1, free * (1 - side) * (1 - b2)], [B.hairB2, free * (1 - side) * b2 * (1 - b3)], [B.hairB3, free * (1 - side) * b2 * b3]];
};
export const headOnly = (): W => [[B.head, 1]];
export const topSpring = (y0: number, y1: number) => (_x: number, y: number): W => { const k = sstep(y0, y1, y); return [[B.head, 1 - k], [B.hairT, k]]; };
export const hairPiece = (ls: Lock[], o: { cap?: Sdf; k?: number; kc?: number; tris: number; cell?: number; lo?: P3; hi?: P3; bones?: Piece['bones']; extra?: Sdf; paint?: Piece['paint']; flow?: (x: number, y: number, z: number) => P3; soft?: number }): Piece => {
  const L = locksD(ls, o.k ?? 0.003), lo = [-0.16, 1.55, -0.18], hi = [0.16, 1.84, 0.16]; for (const l of ls) for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], l.lo[i] - 0.006); hi[i] = max(hi[i], l.hi[i] + 0.006); }
  const sdf: Sdf = (x, y, z) => { let d = L(x, y, z); if (o.cap) d = smin(d, o.cap(x, y, z), o.kc ?? 0.006); if (o.extra) d = min(d, o.extra(x, y, z)); return d; };
  const P = (o.paint ?? lockPaint(ls)) as (x: number, y: number, z: number) => V, F = lockFlow(ls, o.flow ?? ((x, y, z) => lay([x, y, z], [x * 2, -1, z > 0.03 ? 0.6 : -0.4])));
  return { sdf, lo: o.lo ?? (lo as unknown as P3), hi: o.hi ?? (hi as unknown as P3), cell: o.cell ?? 0.0024, tris: Math.round(o.tris * 0.72), lod: [0.44, 0.135], mat: MAT.hair, paint: (x, y, z) => soften(P(x, y, z), edge(x, y, z, o.soft)), flow: F, bones: o.bones ?? hairW, ao: 0.95, slack: 1.7, occ: cranium };
};
void curve; void smax;
