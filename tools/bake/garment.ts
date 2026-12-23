// Garments: a designed silhouette, exact openings, a bake-time drape, then thickness, ribs, pockets and seams cut from the same cloth.
import { type P3, type Sdf, abs, clamp, cos, exp, hypot, lerp, max, min, pow, sin, smin, smax, sstep, PI } from './sdf.ts';
import { arm, foot, leg, neck, torso } from './body.ts';
import { armA, armU, prof, seamE, sleeveW } from './cloth.ts';
import type { MeshPiece } from './mesh.ts';
import { bodyW, legBlend, type W } from './weights.ts';
import { B, MAT } from '../../client/chars/rig.ts';
import { drape, lazyField, type Drape, type Field } from './sim.ts';
import { band, lined, rimLoops, type Band, cut, merge, mirrorSheet, normals, puff, skin, smooth, subdivide, tagBy, thicken, sweep, mergeSolid, type Fn, type Sheet, type Solid, type Thick } from './sheet.ts';

/** Skin below the jaw, and what a top has to clear at the hips (whatever trousers are underneath). */
export const flesh: Sdf = (x, y, z) => { const X = abs(x); let d = y < 0.72 ? 1 : torso(x, y, z); if (y > 1.3) d = smin(d, neck(x, y, z), 0.03); if (X > 0.04 && y > 0.8) d = smin(d, arm(X, y, z), 0.055); if (y < 1.05) { let l = leg(X, y, z); if (y < 0.24) l = smin(l, foot(X, y, z), 0.02); d = smin(d, l, y > 0.8 ? 0.03 : 0.012); } return d; };
let fld: Field | null = null;
export const field = () => (fld ??= lazyField(flesh));
/** Everything worn on the legs stays inside this envelope above the crotch, and every top stays outside it. */
const HIPS = 0.0165;
const hipGap = (y: number, g: number) => lerp(g, max(g, HIPS + 0.007), sstep(1.045, 1.0, y));

/* ------------------------------------------------ tops */
export interface TopCut {
  half: readonly number[]; deep: readonly number[];      // half width, half depth by height
  off: number;                                           // stand-off over the shoulders
  hem: number; dip?: number; curve?: number;             // hem height, drop at the back, shirt-tail curve at the sides
  neck: { w: number; f: number; b: number; vee?: number; y?: number }; // half width, height of the lowest point in front and behind, point of a vee
  sleeve?: { end: number; r: readonly number[]; sag?: readonly number[]; oval?: number };
  armhole?: { x: number; low: number };                  // sleeveless: strap edge, depth
  seam?: number;                                         // how far the shoulder seam drops down the arm
  square?: number;
}
export interface TopSim { along?: number; round?: number; sleeveAlong?: number; sleeveRound?: number; bend?: number; hold?: Fn; gap?: number; steps?: number; keep?: number; relief?: Fn; cell?: number; polish?: number; ease?: Drape['ease'] }
export interface Edges { hem: Fn; sleeve: Fn; neck: Fn; arm: Fn; seam: Fn }
export interface Garment { f: Sdf; e: Edges; sheet: () => Sheet; cover: Sdf; bones: (x: number, y: number, z: number) => W; c: TopCut }
const ZC = -0.006;
export function top(c: TopCut, s: TopSim = {}): Garment {
  const sq = c.square ?? 2.35, S = c.sleeve, drop = c.seam ?? 0;
  const f: Sdf = (x, y, z) => {
    const X = abs(x), rx = prof(c.half, y), rz = prof(c.deep, y), k = pow(pow(X / rx, sq) + pow(abs(z - ZC) / rz, sq), 1 / sq);
    let d = max((k - 1) * min(rx, rz), y - 1.31);
    if (y > 1.02) d = smin(d, max(smin(torso(x, y, z), y > 1.2 ? arm(X, y, z) : 1, 0.05) - c.off, 1.06 - y, S ? -9 : armA(x, y) - 0.1), 0.05); else d = smin(d, min(torso(x, y, z), leg(X, y, z)) - HIPS - 0.007 - 0.006 * sstep(0.98, 0.92, y), 0.03);
    if (y > 1.3) d = smin(d, neck(x, y, z) - c.off * 0.5, 0.03);
    if (S && X > 0.05) { const a = armA(x, y), u = armU(x, y) - (S.sag ? prof(S.sag, a) : 0), w = (z + 0.018 - 0.018 * sstep(0.3, 0.5, a)) / (S.oval ?? 1), t = max(hypot(u, w) - prof(S.r, a), -0.01 - a); d = smin(d, min(t, max(arm(X, y, z) - 0.006, 0.02 - a)), 0.05); }
    return d;
  };
  const e: Edges = {
    hem: (x, y, z) => S && abs(x) > 0.27 ? 0.05 : y - (c.hem - (c.dip ?? 0) * sstep(0.04, -0.08, z) + (c.curve ?? 0) * sstep(0.1, 0.19, abs(x))),
    sleeve: S ? (x, y, z) => max(S.end - armA(x, y), armU(x, y) - 0.15) : () => 1,
    // Drawn as a tailor would, in front view: an ellipse whose bottom sits at `f` in front and `b` behind.
    neck: (x, y, z) => { const Y = c.neck.y ?? 1.472, q = sstep(-0.055, 0.03, z), H = Y - lerp(c.neck.b, c.neck.f, q), v = min(0, y - Y), k = hypot(x / c.neck.w, v / H), gr = hypot(x / (c.neck.w * c.neck.w), v / (H * H)) / (k || 1); let d = (k - 1) / max(gr, 6); if (c.neck.vee && z > 0) d = smin(d, (abs(x) - (y - c.neck.vee) * 0.6) * 0.857, 0.006); d = min(d, Y + 0.036 - y); return y < 1.2 ? max(d, 0.03) : d; },
    arm: c.armhole ? (x, y, z) => { const X = abs(x), h = c.armhole!; const u = X - h.x - 0.55 * pow(clamp((1.37 - y) / (1.37 - h.low)), 3) * 0.12, v = h.low - y; return u < 0 || v > 0 ? max(-u, v) : -min(u, -v); } : () => 1,
    seam: (x, y) => seamE(x, y) - drop,
  };
  const armT = (x: number, y: number) => (S ? sstep(-0.005, 0.07, seamE(x, y) - drop * 0.5) : 0), DOWN = 0.6;
  let made: Sheet | null = null;
  const sheet = () => {
    if (made) return made; const reachX = S ? 0.24 + (S.end + 0.08) * 0.72 : 0.32;
    let m = skin(f, [-reachX, c.hem - 0.07 - (c.dip ?? 0), -0.27], [reachX, 1.56, 0.27], s.cell ?? 0.0125);
    for (const g of [e.hem, e.neck, e.sleeve, e.arm]) m = cut(m, (x, y, z) => -g(x, y, z));
    m = drape(m, {
      body: field(), gap: (_x, y) => max(hipGap(y, s.gap ?? 0.0045), 0.029 * sstep(0.98, 0.92, y)), bend: s.bend, steps: s.steps, keep: s.keep,
      pull: (x, y) => { const t = armT(x, y), sg = x < 0 ? -1 : 1, v: P3 = [sg * sin(DOWN) * t, -lerp(1, cos(DOWN), t), 0]; return [v[0], v[1], v[2]]; },
      ease: s.ease ?? ((x, y) => { const t = armT(x, y), sg = x < 0 ? -1 : 1; return { t: t > 0.5 ? [sg * Math.SQRT1_2, -Math.SQRT1_2, 0] : [0, 1, 0], along: lerp(s.along ?? 1.015, s.sleeveAlong ?? 1.02, t), round: lerp(s.round ?? 1.015, s.sleeveRound ?? 1.01, t) }; }),
      pin: (x, y, z) => max(0.35 * sstep(0.03, 0.0, e.neck(x, y, z)), s.hold?.(x, y, z) ?? 0),
    });
    m = smooth(subdivide(smooth(m, s.polish ?? 2)), 1); if (s.relief) m = puff(m, s.relief);
    return made = m;
  };
  const bones = (x: number, y: number, z: number): W => { const t = armT(x, y); const a = t < 1 ? hangW(c.hem)(x, y, z) : [], b = t > 0 ? sleeveW(x, y, z) : []; return [...a.map(([i, w]) => [i, w * (1 - t)] as [number, number]), ...b.map(([i, w]) => [i, w * t] as [number, number])]; };
  const cover: Sdf = (x, y, z) => {
    const inArm = S && armA(x, y) > 0.02 && armU(x, y) < 0.14; let d = max(f(x, y, z) - 0.004, inArm ? armA(x, y) - S!.end + (S!.end < 0.35 ? 0.034 : 0.03) : c.hem + 0.035 - y); d = max(d, 0.024 - e.neck(x, y, z)); if (c.armhole) d = max(d, 0.095 - e.arm(x, y, z)); return d;
  };
  return { f, e, sheet, cover, bones, c };
}
const HEM = B.hem;
/** Shirts hang from the ribs: below the waist they follow the pelvis and a springy hem bone, and the thighs right at the hem. */
export const hangW = (hem: number) => (x: number, y: number, z: number): W => {
  const X = min(abs(x), lerp(0.145, 0.32, sstep(1.27, 1.37, y))), w = bodyW(x < 0 ? -X : X, max(y, 1.02), z), low = sstep(1.12, hem, y) * sstep(1.04, 0.94, hem); if (low <= 0) return w;
  const legs = legBlend(x, y, z) * 0.92 * sstep(1.0, 0.93, y), h = low * 0.45 * (1 - legs), k = 1 - legs - h, r: W = w.map(([b, v]) => [b, v * k]); r.push([HEM, h]);
  if (legs > 0) { const l = sstep(-0.045, 0.045, x); r.push([B.thighL, legs * l], [B.thighR, legs * (1 - l)]); } return r;
};

/** Cut a region from the draped sheet and give it body. keep > 0 is inside the region. */
export interface Bit extends Thick { keep?: Fn[]; lines?: Fn[]; mat: number | ((x: number, y: number, z: number, was: number) => number); tris: number; lod?: [number, number]; minLod?: number; raise?: Fn; seam?: Fn; tint?: MeshPiece['tint']; err?: number; lock?: MeshPiece['lock'] }
export const bit = (g: { sheet: () => Sheet; bones: MeshPiece['bones'] }, b: Bit): MeshPiece => ({
  solid: () => { let m = g.sheet(); for (const k of b.keep ?? []) m = cut(m, (x, y, z) => -k(x, y, z)); for (const l of [...(b.lines ?? []), ...(b.seam ? [b.seam] : [])]) m = cut(m, l, 'both'); m = tagBy({ ...m, tag: m.tag.slice() }, typeof b.mat === 'number' ? () => b.mat as number : b.mat); if (b.raise) m = puff(m, b.raise); return thicken(m, b); },
  tris: b.tris, err: b.err, lock: b.lock, lod: b.lod, minLod: b.minLod, bones: g.bones, tint: b.tint ?? (b.seam ? (x, y, z) => [min(1, abs(b.seam!(x, y, z)) / 0.031), 0] : undefined),
});
/** Point on the cloth above a place on the pattern, looking at the front (or back). */
export function locate(s: Sheet, x: number, y: number, front = true, lift = 0): { p: P3; n: P3 } {
  const N = nCache.get(s) ?? normals(s.p, s.idx); nCache.set(s, N); let best: { p: P3; n: P3 } | null = null, bd = 1e9;
  for (let t = 0; t < s.idx.length; t += 3) {
    const a = s.idx[t] * 3, b = s.idx[t + 1] * 3, c = s.idx[t + 2] * 3, z = (s.r[a + 2] + s.r[b + 2] + s.r[c + 2]) / 3; if (z > -0.01 !== front) continue;
    const x1 = s.r[b] - s.r[a], y1 = s.r[b + 1] - s.r[a + 1], x2 = s.r[c] - s.r[a], y2 = s.r[c + 1] - s.r[a + 1], px = x - s.r[a], py = y - s.r[a + 1], det = x1 * y2 - x2 * y1; if (abs(det) < 1e-12) continue;
    const u = (px * y2 - x2 * py) / det, v = (x1 * py - px * y1) / det, out = max(-u, -v, u + v - 1, 0); if (out < bd) { bd = out; const w = 1 - u - v, at = (q: Float64Array, k: number) => q[a + k] * w + q[b + k] * u + q[c + k] * v, n: P3 = [at(N, 0), at(N, 1), at(N, 2)]; best = { p: [at(s.p, 0) + n[0] * lift, at(s.p, 1) + n[1] * lift, at(s.p, 2) + n[2] * lift], n }; if (out === 0) return best; }
  }
  return best!;
}
const nCache = new WeakMap<Sheet, Float64Array>();

/* ------------------------------------------------ legs */
export interface LegCut { off: number; r: readonly number[]; end: number; waist: number; oval?: number; shift?: readonly number[]; low?: number }
export interface LegSim { along?: Fn; round?: number; bend?: number; hold?: Fn; relief?: Fn; steps?: number; gap?: number; cell?: number; polish?: number; keep?: number }
export interface Legwear { f: Sdf; sheet: () => Sheet; cover: Sdf; bones: (x: number, y: number, z: number) => W; e: { waist: Fn; end: Fn; side: Fn }; c: LegCut }
export const legC = (y: number) => [lerp(0.115, 0.093, sstep(0.1, 0.9, y)), lerp(-0.022, 0.0, sstep(0.08, 0.5, y))];
export function legs(c: LegCut, s: LegSim = {}): Legwear {
  const f: Sdf = (x, y, z) => {
    const X = abs(x), [cx, cz0] = legC(y), cz = cz0 + (c.shift ? prof(c.shift, y) : 0), R = prof(c.r, y); let d = max(hypot(X - cx, (z - cz) / (c.oval ?? 1)) - R, y - 0.87); d = smin(d, max(leg(X, y, z) - c.off, y - 0.95), 0.02);
    const hip = max(min(torso(x, y, z), leg(X, y, z)) - min(c.off, HIPS - 0.004), 0.8 - y); d = smin(d, hip, 0.04);
    if (y > 0.86) d = max(d, min(torso(x, y, z), leg(X, y, z)) - lerp(0.03, HIPS - 0.003, sstep(0.86, 0.94, y)));
    return y < 0.83 ? smax(d, 0.0125 * sstep(0.835, 0.79, y) - X, 0.006) : d;
  };
  const e = { waist: (x: number, y: number) => c.waist - y, end: (x: number, y: number) => y - c.end, side: (x: number, y: number, z: number) => (abs(x) < 0.1 ? 0.05 : z + 0.006) }, low = c.low ?? 0;
  const bones = (x: number, y: number, z: number): W => bodyW(clamp(x, -0.17, 0.17), max(y, low), z);
  let made: Sheet | null = null;
  const sheet = () => {
    if (made) return made; let m = skin(f, [-0.28, c.end - 0.05, -0.24], [0.28, c.waist + 0.04, 0.24], s.cell ?? 0.0115); m = cut(m, (x, y) => y - c.waist); m = cut(m, (x, y) => c.end - y);
    m = drape(m, { body: field(), gap: (_x, y) => max(s.gap ?? 0.004, c.end < 0.4 && c.off > 0.005 ? 0.009 * sstep(0.49, 0.46, y) : 0), bend: s.bend, steps: s.steps, split: 0.8, keep: s.keep, ease: (x, y, z) => ({ t: [0, 1, 0], along: s.along?.(x, y, z) ?? 1.0, round: s.round ?? 1.0 }), pin: (x, y, z) => max(sstep(c.waist - 0.06, c.waist - 0.03, y), s.hold?.(x, y, z) ?? 0) });
    m = smooth(subdivide(smooth(m, s.polish ?? 2)), 1); if (s.relief) m = puff(m, s.relief); return made = m;
  };
  return { f, sheet, bones, e, c, cover: (x, y, z) => max(f(x, y, z) - 0.004, c.end + (c.end > 0.5 ? 0.06 : 0.03) - y, y - c.waist + 0.012) };
}
/** Ridge with a valley either side, along a polyline in the pattern. Drawn, not random. */
export const fold = (pts: P3[], w: number, h: number): Fn => { const seg = pts.slice(1).map((b, i) => [pts[i], b] as const), n = seg.length; return (x, y, z) => { let bd = 1, bt = 0; for (let i = 0; i < n; i++) { const [a, b] = seg[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)), d = hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t); if (d < bd) { bd = d; bt = (i + t) / n; } } if (bd > w * 3) return 0; const u = bd / w; return h * exp(-u * u) * (1 - 0.6 * u * u) * sin(PI * clamp(bt * 0.86 + 0.07)); }; };
export const folds = (l: Fn[]): Fn => (x, y, z) => { let o = 0; for (const f of l) o += f(x, y, z); return o; };
/** Cloth whose edges are all finished with bands. */
export interface Panel { keep?: Fn[]; lines?: Fn[]; seam?: Fn; mat: number | ((x: number, y: number, z: number, was: number) => number); tris: number; th?: number; inner?: number; inside?: Fn; tuck?: Fn; lod?: [number, number]; tint?: MeshPiece['tint']; raise?: Fn }
export const panel = (g: { sheet: () => Sheet; bones: MeshPiece['bones'] }, b: Panel): MeshPiece => ({
  solid: () => { let m = g.sheet(); for (const k of b.keep ?? []) m = cut(m, (x, y, z) => -k(x, y, z)); for (const l of [...(b.lines ?? []), ...(b.seam ? [b.seam] : [])]) m = cut(m, l, 'both'); m = tagBy({ ...m, tag: m.tag.slice() }, typeof b.mat === 'number' ? () => b.mat as number : b.mat); if (b.raise) m = puff(m, b.raise); return lined(m, { th: b.th ?? 0.0024, inner: b.inner ?? MAT.inner, inside: b.inside, lift: b.tuck ? (x, y, z) => -0.0016 * sstep(0.009, 0.002, b.tuck!(x, y, z)) : undefined }); },
  tris: b.tris, lod: b.lod, bones: g.bones, tint: b.tint ?? (b.seam ? (x, y, z) => [min(1, abs(b.seam!(x, y, z)) / 0.031), 0] : undefined),
});
export const edging = (g: { sheet: () => Sheet; bones: MeshPiece['bones'] }, e: Fn, b: Band & { tris: number; lod?: [number, number]; pick?: Fn }): MeshPiece => ({ solid: () => band(b.pick ? cut(g.sheet(), (x, y, z) => -b.pick!(x, y, z)) : g.sheet(), e, b), tris: b.tris, err: Math.min(0.006, b.th * 0.35), lod: b.lod ?? [0.4, 0.16], bones: g.bones });
export const mirrored = (f: Fn): Fn => (x, y, z) => f(abs(x), y, z);
export const solids = (solid: () => Solid, tris: number, bones: MeshPiece['bones'], o: Partial<MeshPiece> = {}): MeshPiece => ({ solid, tris, bones, ...o });
void merge; void mirrorSheet; void MAT; void smax;

/* ------------------------------------------------ things sewn on */
/** Nearest point of the draped cloth to a place on the pattern. */
export function onto(s: Sheet, q: readonly number[]): { p: P3; n: P3; r: P3 } {
  const N = nCache.get(s) ?? normals(s.p, s.idx); nCache.set(s, N); let bd = 1e9, bi = 0, bu = 0, bv = 0; const R = s.r, [x, y, z] = q;
  for (let t = 0; t < s.idx.length; t += 3) {
    const a = s.idx[t] * 3; const ax = R[a] - x, ay = R[a + 1] - y, az = R[a + 2] - z; if (ax * ax + ay * ay + az * az > bd + 0.0012) continue; const b = s.idx[t + 1] * 3, c = s.idx[t + 2] * 3, e1 = [R[b] - R[a], R[b + 1] - R[a + 1], R[b + 2] - R[a + 2]], e2 = [R[c] - R[a], R[c + 1] - R[a + 1], R[c + 2] - R[a + 2]];
    const a11 = e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2], a12 = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2], a22 = e2[0] * e2[0] + e2[1] * e2[1] + e2[2] * e2[2], b1 = -(e1[0] * ax + e1[1] * ay + e1[2] * az), b2 = -(e2[0] * ax + e2[1] * ay + e2[2] * az), det = a11 * a22 - a12 * a12 || 1e-12; let u = clamp((b1 * a22 - b2 * a12) / det), v = clamp((a11 * b2 - a12 * b1) / det); if (u + v > 1) { const k = u + v; u /= k; v /= k; }
    const dx = ax + e1[0] * u + e2[0] * v, dy = ay + e1[1] * u + e2[1] * v, dz = az + e1[2] * u + e2[2] * v, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = t; bu = u; bv = v; }
  }
  const [a, b, c] = [s.idx[bi] * 3, s.idx[bi + 1] * 3, s.idx[bi + 2] * 3], w = 1 - bu - bv, m = (A: Float64Array): P3 => [0, 1, 2].map(k => A[a + k] * w + A[b + k] * bu + A[c + k] * bv) as unknown as P3, n = m(N), l = hypot(...n) || 1; return { p: m(s.p), n: [n[0] / l, n[1] / l, n[2] / l], r: m(R) };
}
type Host = { sheet: () => Sheet; bones: MeshPiece['bones'] };
/** A patch laid on the cloth: pocket, flap, placket, badge. map gives a place on the pattern for u, v in 0..1; corners are rounded by the map. */
export const patch = (g: Host, map: (u: number, v: number) => readonly [number, number, number], o: { nu?: number; nv?: number; lift: number | ((u: number, v: number) => number); th: number; mat: number; tris?: number; minLod?: number; bones?: MeshPiece['bones'] }): MeshPiece => ({
  solid: () => { const s = g.sheet(), nu = o.nu ?? 14, nv = o.nv ?? 14, p: number[] = [], r: number[] = [], idx: number[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = onto(s, map(i / nu, j / nv)), h = typeof o.lift === 'number' ? o.lift : o.lift(i / nu, j / nv); for (let k = 0; k < 3; k++) { p.push(q.p[k] + q.n[k] * h); r.push(q.r[k]); } } const W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; idx.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
    let m: Sheet = { p: new Float64Array(p), r: new Float64Array(r), idx: new Uint32Array(idx), tag: new Uint8Array(idx.length / 3).fill(o.mat) }; const c = onto(s, map(0.5, 0.5)).n, N = normals(m.p, m.idx), i = Math.floor(nv / 2) * W + Math.floor(nu / 2); if (N[i * 3] * c[0] + N[i * 3 + 1] * c[1] + N[i * 3 + 2] * c[2] < 0) { const ix = m.idx.slice(); for (let t = 0; t < ix.length; t += 3) { const q = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = q; } m = { ...m, idx: ix }; } return thicken(m, { th: o.th }); },
  err: 0.0022, tris: o.tris ?? 420, lod: [0.4, 0.14], minLod: o.minLod, bones: o.bones ?? g.bones,
});
/** Cord or stitch line lying on the cloth. */
export const cord = (g: Host, pts: readonly (readonly number[])[], r: number, mat: number, o: { lift?: number; flat?: number; seg?: number; tris?: number; minLod?: number; free?: (i: number, p: P3) => P3; bones?: MeshPiece['bones'] } = {}): MeshPiece => ({ solid: () => { const s = g.sheet(), q = pts.map(p => onto(s, p)), P = q.map((a, i): P3 => { const h = o.lift ?? r * 0.8, v: P3 = [a.p[0] + a.n[0] * h, a.p[1] + a.n[1] * h, a.p[2] + a.n[2] * h]; return o.free ? o.free(i, v) : v; }), out = sweep(P, r, r * (o.flat ?? 1), q.map(a => a.n), mat, o.seg ?? 6); q.forEach((a, i) => { for (let k = 0; k < (o.seg ?? 6); k++) out.rest.splice((i * (o.seg ?? 6) + k) * 3, 3, ...a.r); }); return out; }, tris: o.tris ?? 260, err: r * 0.3, lod: [0.4, 0.2], minLod: o.minLod ?? 1, bones: o.bones ?? g.bones });
/** Domed button on the cloth. */
export const button = (g: Host, at: readonly number[][], r: number, h: number, mat: number, minLod = 1): MeshPiece => ({ solid: () => mergeSolid(...at.map(a => { const q = onto(g.sheet(), a), n = q.n, ax: P3 = abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], tx = ax[1] * n[2] - ax[2] * n[1], ty = ax[2] * n[0] - ax[0] * n[2], tz = ax[0] * n[1] - ax[1] * n[0], tl = hypot(tx, ty, tz), t = [tx / tl, ty / tl, tz / tl], b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], o: Solid = { pos: [], nor: [], rest: [], edge: [], mat: [], idx: [] }, S = 12, ring = [[1, -0.2], [1, 0.45], [0.86, 0.8], [0.66, 0.72], [0.4, 0.98], [0.001, 1.05]]; ring.forEach(([w, k]) => { for (let i = 0; i < S; i++) { const c = cos((i / S) * 2 * PI) * r * w, e = sin((i / S) * 2 * PI) * r * w; o.pos.push(...[0, 1, 2].map(j => q.p[j] + t[j] * c + b[j] * e + n[j] * h * k)); o.rest.push(...q.r); o.edge.push(0.06); o.mat.push(mat); } }); for (let j = 0; j < ring.length - 1; j++) for (let i = 0; i < S; i++) { const u = j * S + i, v = j * S + (i + 1) % S; o.idx.push(u, v, v + S, u, v + S, u + S); } o.nor = Array.from(normals(o.pos, new Uint32Array(o.idx))); return o; })), tris: 110 * at.length, lod: [0.4, 0.2], minLod, bones: g.bones });

/* ------------------------------------------------ collars */
const turn = (g: Garment, count: number, gap: number) => {
  // The neckline as drawn, walked round from the front, so a collar grows out of exactly the edge it is sewn to.
  const s = g.sheet(), n = nCache.get(s) ?? normals(s.p, s.idx), loop = rimLoops(s, g.e.neck, n).sort((a, b) => b.length - a.length)[0], th = (q: { r: number[] }) => Math.atan2(q.r[0], q.r[2] + 0.03), by = loop.map(q => ({ q, a: th(q) })).sort((u, v) => u.a - v.a);
  return Array.from({ length: count }, (_, i) => { const a = gap > 0 ? gap + ((2 * PI - 2 * gap) * i) / (count - 1) : (2 * PI * i) / count, w = a > PI ? a - 2 * PI : a; let P = [0, 0, 0], R = [0, 0, 0], W = 0; for (const { q, a: b } of by) { let d = abs(b - w); if (d > PI) d = 2 * PI - d; const k = exp(-((d / 0.07) ** 2)); if (k < 1e-4) continue; W += k; for (let c = 0; c < 3; c++) { P[c] += q.p[c] * k; R[c] += q.r[c] * k; } } P = P.map(v => v / W); R = R.map(v => v / W); return { a: w, p: P, r: R }; });
};
/**
 * Stand or fold-over collar. path(t, a) gives [out from the neck, up] in metres for t = 0 (seam) .. 1 (free edge) at angle a (0 front, +-PI back).
 */
export const collar = (g: Garment, o: { gap: number; path: (t: number, a: number) => [number, number]; rows?: number; cols?: number; th: number; mat: number; inner?: number; tris?: number; lean?: number; spread?: (t: number, a: number) => number }): MeshPiece => ({
  solid: () => { const base = turn(g, o.cols ?? 60, o.gap), nv = o.rows ?? 7, p: number[] = [], r: number[] = [], idx: number[] = [], U = base.length, closed = o.gap <= 0;
    for (let j = 0; j <= nv; j++) for (const b of base) { const [out, up] = o.path(j / nv, b.a), ox = sin(b.a), oz = cos(b.a), sp = o.spread?.(j / nv, b.a) ?? 0; // A neck is narrower than the neckline, and highest at the shoulders: lean in, and let the free edge run level.
      let bx = b.p[0], bz = b.p[2], h = up; if (o.lean) { const R = Math.hypot(bx, bz + 0.03), k = sstep(0, 0.045, up) * max(0, 1 - o.lean / R); bx -= bx * k; bz -= (bz + 0.03) * k; if (up > 0) h = up * (1 - 0.7 * ox * ox); }
      p.push(bx + ox * out + Math.sign(b.a) * sp, b.p[1] + h, bz + oz * out); r.push(b.r[0] + ox * out, b.r[1] + up, b.r[2] + oz * out); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < (closed ? U : U - 1); i++) { const a = j * U + i, b = j * U + (i + 1) % U; idx.push(a, b, b + U, a, b + U, a + U); }
    return thicken({ p: new Float64Array(p), r: new Float64Array(r), idx: new Uint32Array(idx), tag: new Uint8Array(idx.length / 3).fill(o.mat) }, { th: o.th, inside: 0.2, inner: o.inner }); },
  tris: o.tris ?? 1500, lod: [0.36, 0.13], bones: (x, y, z) => bodyW(x, min(y, 1.45), z),
});
/** Straight strip down the front (or anywhere) of the pattern. */
export const strip = (g: Host, x: number, hw: number, y0: number, y1: number, o: { lift: number; th: number; mat: number; tris?: number; minLod?: number }) => patch(g, (u, v) => [x + (u * 2 - 1) * hw, lerp(y0, y1, v), 0.13], { nu: 2, nv: Math.round((y1 - y0) / 0.013), tris: 260, ...o });
