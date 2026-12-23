// Hair: stacks of thin shells over the scalp for anything clipped or cropped, ribbons for anything long, tubes for braids, locs and twists.
// Vertex format (read by client/chars/hairshade.ts): dir is the way the strand runs; rest means
//   shells  (MAT.strand, MAT.beard): the root on the scalp;      paint = density, height in the hair 0..1, curl
//   ribbons (MAT.hair):  across 0..1, metres along, lock id 0..1; paint = solidity at the root, 0..1 along, shade
//   tubes   (MAT.coil):  around 0..1, metres along, lock id 0..1; paint = braid 0 / twist .5 / loc 1, 0..1 along, shade
import { MeshoptSimplifier } from 'meshoptimizer';
import { B, MAT } from '../../client/chars/rig.ts';
import { BODY_N, type P3 } from './person.ts';
import { HEADNESS } from './builds.ts';
import { REF, REF_NOR, SKIN_TRIS } from './part_human.ts';
import { Shell } from './shell.ts';
import type { Baked } from './mesh.ts';

export const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a: number, b: number, v: number) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], lay = (d: P3, n: P3): P3 => unit(add(d, n, -dot(d, n)));
export const rnd = (seed: number) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Unit vector in two bytes (octahedral). */
export const oct = (d: P3) => { const l = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) || 1; let u = d[0] / l, v = d[1] / l; if (d[2] < 0) { const t = u; u = (1 - Math.abs(v)) * (t < 0 ? -1 : 1); v = (1 - Math.abs(t)) * (v < 0 ? -1 : 1); } return Math.round(u * 127 + 128) + 256 * Math.round(v * 127 + 128); };

/** Height of the hair's edge round the head. The same curve is in client/chars/skin.ts. */
export function hairline([x, y, z]: P3) {
  void y; const X = Math.abs(x), front = 1.7665 - 2.6 * X * X, side = mix(front, 1.718, ss(0.047, 0.07, X)); let l = mix(side, 1.69, ss(0.1, 0.078, z) * ss(0.05, 0.066, X)); l = mix(l, 1.665, ss(0.07, 0.058, z) * ss(0.06, 0.07, X)); return mix(l, 1.6, ss(0.028, -0.012, z));
}
export const isEar = ([x, y, z]: P3) => Math.abs(x) > 0.0805 && y > 1.65 && y < 1.724 && z > -0.008;
const P = (v: number): P3 => [REF[v * 3], REF[v * 3 + 1], REF[v * 3 + 2]], NN = (v: number): P3 => [REF_NOR[v * 3], REF_NOR[v * 3 + 1], REF_NOR[v * 3 + 2]];

export interface Patch { p: P3[]; n: P3[]; idx: number[] }
/** Skin inside `use`, split finer (rounded, not flat) so the outline of a head has no corners. */
export function patch(use: (p: P3) => boolean, fine = 1): Patch {
  const map = new Map<number, number>(), o: Patch = { p: [], n: [], idx: [] }, id = (v: number) => { let i = map.get(v); if (i === undefined) { i = o.p.length; map.set(v, i); o.p.push(P(v)); o.n.push(NN(v)); } return i; };
  for (let t = 0; t < SKIN_TRIS.length; t += 3) { const q = [SKIN_TRIS[t], SKIN_TRIS[t + 1], SKIN_TRIS[t + 2]]; if (q.every(v => v < BODY_N && HEADNESS[v] > 0.12) && q.some(v => use(P(v))) && !q.some(v => isEar(P(v)))) o.idx.push(...q.map(id)); }
  for (let k = 0; k < fine; k++) { const mid = new Map<string, number>(), m = (a: number, b: number) => { const key = a < b ? a + '_' + b : b + '_' + a; let i = mid.get(key); if (i === undefined) { i = o.p.length; mid.set(key, i); const c = add(add([0, 0, 0], o.p[a], 0.5), o.p[b], 0.5), pa = add(c, o.n[a], -dot(add(c, o.p[a], -1), o.n[a])), pb = add(c, o.n[b], -dot(add(c, o.p[b], -1), o.n[b])); o.p.push(add(c, add(add(pa, pb), c, -2), 0.36)); o.n.push(unit(add(o.n[a], o.n[b]))); } return i; }, ix: number[] = []; for (let t = 0; t < o.idx.length; t += 3) { const [a, b, c] = o.idx.slice(t, t + 3), d = m(a, b), e = m(b, c), f = m(c, a); ix.push(a, d, f, d, b, e, f, e, c, d, e, f); } o.idx = ix; }
  return o;
}
const HEAD = (() => { const ix: number[] = []; for (let t = 0; t < SKIN_TRIS.length; t += 3) if ([0, 1, 2].every(k => HEADNESS[SKIN_TRIS[t + k]] > 0.1)) ix.push(SKIN_TRIS[t], SKIN_TRIS[t + 1], SKIN_TRIS[t + 2]); return new Shell(REF, ix, 0.012, REF_NOR); })();
/** Nearest skin: the point, its normal, and how far off it we are. */
export function skinAt(q: P3) { const r = HEAD.near(q[0], q[1], q[2], 0.3), ix = HEAD.idx, w = [1 - r.u - r.v, r.u, r.v], p: P3 = [0, 0, 0], n: P3 = [0, 0, 0]; if (r.t < 0) return { p: q, n: unit(q), d: 9 }; for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { p[c] += REF[ix[r.t + k] * 3 + c] * w[k]; n[c] += REF_NOR[ix[r.t + k] * 3 + c] * w[k]; } return { p, n: unit(n), d: r.d }; }
/** Move a point so it floats exactly h off the skin. */
export const float = (q: P3, h: number): P3 => { const s = skinAt(q); return add(s.p, s.n, h); };

export class Out {
  pos: number[] = []; rest: number[] = []; nor: number[] = []; ao: number[] = []; mat: number[] = []; paint: number[] = []; bi: number[] = []; bw: number[] = []; dir: number[] = []; lods: number[][] = [[], [], []];
  v(p: P3, n: P3, d: P3, rest: P3, mat: number, paint: P3, ao: number, bones: [number, number][] = [[B.head, 1]]) {
    this.pos.push(...p); this.nor.push(...n); this.rest.push(...rest); this.mat.push(mat); this.paint.push(...paint.map(q => Math.round(cl(q) * 255))); this.ao.push(cl(ao)); this.dir.push(oct(d)); const bs = bones.filter(b => b[1] > 0.01).sort((a, b) => b[1] - a[1]).slice(0, 4), s = bs.reduce((a, b) => a + b[1], 0); let left = 255; for (let k = 0; k < 4; k++) { const w = k < bs.length ? (k === bs.length - 1 ? left : Math.round((bs[k][1] / s) * 255)) : 0; left -= w; this.bi.push(k < bs.length ? bs[k][0] : 0); this.bw.push(w); } return this.ao.length - 1;
  }
  done(): Baked { return { pos: new Float32Array(this.pos), rest: new Float32Array(this.rest), nor: new Float32Array(this.nor), ao: new Float32Array(this.ao), mat: new Uint8Array(this.mat), paint: new Uint8Array(this.paint), bi: new Uint8Array(this.bi), bw: new Uint8Array(this.bw), dir: new Uint16Array(this.dir), lods: this.lods.map(l => new Uint32Array(l)) }; }
}

/** At a root: length in metres, lean 0 (straight up) to 1 (flat), the way it is combed, and how densely it grows. */
export interface Strand { len: number; lean: number; to: P3; dens: number; curl?: number; lift?: number }
export interface ShellCut { at: (p: P3, n: P3) => Strand; n?: [number, number, number]; tris?: [number, number, number]; mat?: number; use?: (p: P3) => boolean; bones?: (p: P3, t: number) => [number, number][] }
export async function shells(o: Out, c: ShellCut) {
  await MeshoptSimplifier.ready; const use = c.use ?? (p => p[1] > hairline(p) - 0.007 && !isEar(p)), g = patch(use), S = c.n ?? [14, 6, 2], T = c.tris ?? [640, 330, 150], flat = new Float32Array(g.p.flat()), scale = MeshoptSimplifier.getScale(flat, 3), attr = new Float32Array(g.n.flat());
  const cut = (n: number) => MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(g.idx), flat, 3, attr, 3, [0.02 / scale, 0.02 / scale, 0.02 / scale], null, n * 3, 1, ['Regularize'])[0], L = T.map(cut), used = [...new Set(L.flatMap(l => [...l]))], at = new Map(used.map((v, i) => [v, i])), N = S[0], base = o.ao.length;
  // Which of the full stack each level keeps: always the outermost.
  const keep = S.map(k => new Set(Array.from({ length: k }, (_, i) => Math.round(((i + 1) / k) * N)))), roots = used.map(v => { const p = g.p[v], n = g.n[v], s = c.at(p, n), to = lay(s.to, n); return { p, n, s, to }; });
  for (let k = 1; k <= N; k++) { const t = k / N; for (const { p, n, s, to } of roots) {
    const pt = (t: number): P3 => { const up = s.len * (t * (1 - s.lean) + s.lean * (1 - (1 - t) ** 2.2) * (s.lift ?? 0.32)), along = s.len * s.lean * t ** 1.35; const lift = up + 0.0012 /* clear of the skin where the coarser cap cuts a corner */, q = add(add(p, n, lift), to, along); return along > 0.004 ? float(q, lift) : q; };
    const q = pt(t), a = pt(Math.max(0, t - 0.12)), d = unit(add(q, a, -1)); o.v(q, unit(add(n, d, 0.25)), d, p, c.mat ?? MAT.strand, [s.dens, t, s.curl ?? 0], mix(0.45, 1, t), c.bones?.(p, t)); } }
  L.forEach((l, i) => { for (let k = 1; k <= N; k++) if (keep[i].has(k)) for (const v of l) o.lods[i].push(base + (k - 1) * used.length + at.get(v)!); });
}

/** Points along a guide, evenly spaced. */
export function even(g: P3[], n: number): P3[] { const c = [0]; for (let i = 1; i < g.length; i++) c.push(c[i - 1] + Math.hypot(...add(g[i], g[i - 1], -1))); const L = c[c.length - 1]; return Array.from({ length: n }, (_, k) => { const s = (k / (n - 1)) * L; let i = 1; while (i < g.length - 1 && c[i] < s) i++; const t = cl((s - c[i - 1]) / (c[i] - c[i - 1] || 1)); return add(add([0, 0, 0], g[i - 1], 1 - t), g[i], t); }); }
/** Smooth curve through points. */
export function through(g: P3[], n = 24): P3[] { const o: P3[] = [], m = g.length - 1; for (let k = 0; k <= n; k++) { const u = (k / n) * m, i = Math.min(m - 1, Math.floor(u)), t = u - i, a = g[Math.max(0, i - 1)], b = g[i], c = g[i + 1], d = g[Math.min(m, i + 2)]; o.push([0, 1, 2].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)) as P3); } return o; }
type Bones = (p: P3, t: number) => [number, number][];
export interface Ribbon { w: number; seg?: number; root?: number; tip?: number; shade?: number; id: number; out?: (p: P3) => P3; bones?: Bones; lod?: 0 | 1 | 2; curve?: number; two?: boolean | ((t: number) => boolean) }
/** A lock of hair as a strip, slightly arched across. root and tip: width there against the middle. */
export function ribbon(o: Out, guide: P3[], r: Ribbon) {
  const seg = r.seg ?? 7, g = even(guide, seg + 1), base = o.ao.length; let along = 0;
  g.forEach((p, i) => {
    const t = i / seg, d = unit(add(g[Math.min(seg, i + 1)], g[Math.max(0, i - 1)], -1)); if (i) along += Math.hypot(...add(p, g[i - 1], -1)); const n0 = r.out ? r.out(p) : skinAt(p).n, n = unit(add(n0, d, -dot(n0, d))), s = cross(d, n), w = r.w * (t < 0.3 ? mix(r.root ?? 0.8, 1, ss(0, 0.3, t)) : mix(1, r.tip ?? 0.55, ss(0.55, 1, t))) * 0.5, bones = r.bones?.(p, t);
    for (const [k, a] of [[0, -1], [1, 0], [2, 1]] as const) o.v(add(add(p, s, a * w), n, a ? -w * (r.curve ?? 0.28) : 0), unit(add(n, s, a * 0.55)), d, [k / 2, along, r.id], MAT.hair, [1, t, r.shade ?? 0.6], mix(0.6, 1, ss(0, 0.25, t)), bones);
  });
  for (let l = 0; l <= (r.lod ?? (cl(r.id) < 0.22 ? 2 : 1)); l++) { const st = l === 0 ? 1 : l === 1 ? 2 : 3; for (let i = 0; i + st <= seg || (i < seg && i % st === 0); i += st) { const j = Math.min(seg, i + st), a = base + i * 3, b = base + j * 3, f = l === 2 ? [[0, 2]] : [[0, 1], [1, 2]]; for (const [x, y] of f) { o.lods[l].push(a + x, a + y, b + x, a + y, b + y, b + x); if (l < 2 && (typeof r.two === 'function' ? r.two(i / seg) : r.two !== false)) o.lods[l].push(a + y, a + x, b + x, a + y, b + x, b + y); } } }
}
export interface Tube { r: number; tip?: number; kind: number; id: number; seg?: number; sides?: number; shade?: number; bones?: Bones; lod?: 0 | 1 | 2; flat?: (p: P3) => P3; squash?: number; ao?: (t: number) => number; close?: boolean }
/** A braid, twist or loc. flat gives the way it is pressed against the head. */
export function tube(o: Out, guide: P3[], u: Tube) {
  const seg = u.seg ?? 8, sides = u.sides ?? 5, g = even(guide, seg + 1), base = o.ao.length; let along = 0, side: P3 | null = null;
  g.forEach((p, i) => { const t = i / seg, d = unit(add(g[Math.min(seg, i + 1)], g[Math.max(0, i - 1)], -1)); if (i) along += Math.hypot(...add(p, g[i - 1], -1)); const ref: P3 = u.flat ? u.flat(p) : side ? cross(side, d) : Math.abs(d[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0], n = lay(ref, d), s = unit(cross(d, n)); side = s; const r = u.r * (t > 0.9 && u.close !== false ? mix(1, 0.35, (t - 0.9) / 0.1) : 1) * mix(1, u.tip ?? 0.8, t), bones = u.bones?.(p, t);
    for (let k = 0; k <= sides; k++) { const a = (k / sides) * Math.PI * 2, c = Math.cos(a), z = Math.sin(a), m = unit(add(add([0, 0, 0], n, c), s, z)); o.v(add(add(p, n, c * r * (u.squash ?? 1)), s, z * r), m, d, [k / sides, along, u.id], MAT.coil, [u.kind, t, u.shade ?? 0.5], u.ao ? u.ao(t) : 1, bones); } });
  const ring = sides + 1; for (let l = 0; l <= (u.lod ?? (u.id < 0.4 ? 2 : 1)); l++) { const st = l === 0 ? 1 : l === 1 ? 2 : 4, kk = l && sides >= 4 ? 2 : 1; for (let i = 0; i < seg; i += st) { const j = Math.min(seg, i + st); for (let k = 0; k < sides; k += kk) { const m = Math.min(sides, k + kk), a = base + i * ring + k, b = base + i * ring + m, c = base + j * ring + k, e = base + j * ring + m; o.lods[l].push(a, b, e, a, e, c); } } }
}
/** Walk over the scalp from a root, following a field, staying h off the skin. */
export function walk(from: P3, field: (p: P3, n: P3, t: number) => P3, len: number, h: (t: number) => number, steps = 16): P3[] { let q = float(from, h(0)); const o: P3[] = [q]; for (let k = 1; k <= steps; k++) { const t = k / steps, s = skinAt(q), d = lay(field(q, s.n, t), s.n); q = float(add(q, d, len / steps), h(t)); o.push(q); } return o; }
/** Roots scattered over the scalp about d apart. */
export function roots(d: number, use: (p: P3) => boolean, seed = 3): { p: P3; n: P3 }[] { const g = patch(p => p[1] > hairline(p) - 0.002 && !isEar(p) && use(p), 1), R = rnd(seed), o: { p: P3; n: P3 }[] = []; for (let k = 0; k < 9000; k++) { const t = Math.floor(R() * (g.idx.length / 3)) * 3; let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const [a, b, c] = g.idx.slice(t, t + 3), w = 1 - u - v, p = add(add(add([0, 0, 0], g.p[a], w), g.p[b], u), g.p[c], v); if (p[1] < hairline(p) || isEar(p) || !use(p) || o.some(q => Math.hypot(...add(q.p, p, -1)) < d)) continue; o.push({ p, n: unit(add(add(add([0, 0, 0], g.n[a], w), g.n[b], u), g.n[c], v)) }); } return o; }
