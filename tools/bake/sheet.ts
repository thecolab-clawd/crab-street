// Open cloth sheets. A garment starts as the skin of a designed volume, gets exact cuts for its openings and panels,
// is draped (sim.ts), smoothed, and only then given thickness. Edges are therefore real curves, never voxel steps.
import type { Sdf } from './sdf.ts';
import { clamp } from './sdf.ts';
import { nets, type Piece } from './mesh.ts';

/** p: where the cloth is. r: where it was cut out (all design functions, weights and prints use this). tag: material per triangle. */
export interface Sheet { p: Float64Array; r: Float64Array; idx: Uint32Array; tag: Uint8Array }
export type Fn = (x: number, y: number, z: number) => number;
const compact = (p: ArrayLike<number>, r: ArrayLike<number>, idx: number[], tag: number[]): Sheet => {
  const map = new Int32Array(p.length / 3).fill(-1), P: number[] = [], R: number[] = [], I = new Uint32Array(idx.length); let n = 0;
  for (let i = 0; i < idx.length; i++) { const v = idx[i]; if (map[v] < 0) { map[v] = n++; P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); R.push(r[v * 3], r[v * 3 + 1], r[v * 3 + 2]); } I[i] = map[v]; }
  return { p: new Float64Array(P), r: new Float64Array(R), idx: I, tag: new Uint8Array(tag) };
};
const project = (f: Sdf, p: Float64Array, i: number, e: number) => {
  const x = p[i], y = p[i + 1], z = p[i + 2], d = f(x, y, z), a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), g = (a * a + b * b + c * c) / (4 * e * e) || 1, k = clamp(d / g, -e * 2, e * 2) / (2 * e);
  p[i] -= a * k; p[i + 1] -= b * k; p[i + 2] -= c * k;
};
export const neighbours = (s: Sheet) => { const n = s.p.length / 3, a: number[][] = Array.from({ length: n }, () => []); for (let t = 0; t < s.idx.length; t += 3) for (let k = 0; k < 3; k++) { const u = s.idx[t + k], v = s.idx[t + (k + 1) % 3]; if (!a[u].includes(v)) a[u].push(v); if (!a[v].includes(u)) a[v].push(u); } return a; };

/** Even mesh of the zero surface of f, relaxed so triangles are close to equal. */
export function skin(f: Sdf, lo: Piece['lo'], hi: Piece['hi'], cell: number, slack = 1.6): Sheet {
  const m = nets({ sdf: f, lo, hi, cell, slack } as Piece), p = new Float64Array(m.pos), s: Sheet = { p, r: p, idx: m.idx, tag: new Uint8Array(m.idx.length / 3) }, nb = neighbours(s), q = new Float64Array(p.length);
  for (let it = 0; it < 6; it++) {
    for (let i = 0; i < nb.length; i++) { const N = nb[i]; let x = 0, y = 0, z = 0; for (const j of N) { x += p[j * 3]; y += p[j * 3 + 1]; z += p[j * 3 + 2]; } const k = N.length || 1; q[i * 3] = p[i * 3] + 0.55 * (x / k - p[i * 3]); q[i * 3 + 1] = p[i * 3 + 1] + 0.55 * (y / k - p[i * 3 + 1]); q[i * 3 + 2] = p[i * 3 + 2] + 0.55 * (z / k - p[i * 3 + 2]); }
    p.set(q); for (let i = 0; i < p.length; i += 3) { project(f, p, i, cell * 0.3); project(f, p, i, cell * 0.3); }
  }
  s.r = p.slice(); return s;
}
/** Cut along g = 0. mode 'in' keeps g < 0; 'both' keeps everything but leaves an edge on the line. */
export function cut(s: Sheet, g: Fn, mode: 'in' | 'both' = 'in'): Sheet {
  const n = s.p.length / 3, p = Array.from(s.p), r = Array.from(s.r), v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = g(r[i * 3], r[i * 3 + 1], r[i * 3 + 2]);
  // Vertices that nearly touch the line slide on to it, so no slivers.
  const best = new Float64Array(n).fill(0.28), to = new Int32Array(n).fill(-1);
  const edge = (a: number, b: number) => { if (v[a] < 0 === v[b] < 0) return; const t = v[a] / (v[a] - v[b]); if (t < best[a]) { best[a] = t; to[a] = b; } if (1 - t < best[b]) { best[b] = 1 - t; to[b] = a; } };
  for (let t = 0; t < s.idx.length; t += 3) for (let k = 0; k < 3; k++) edge(s.idx[t + k], s.idx[t + (k + 1) % 3]);
  const P0 = s.p, R0 = s.r; for (let i = 0; i < n; i++) if (to[i] >= 0) { const j = to[i], t = best[i]; for (let k = 0; k < 3; k++) { p[i * 3 + k] = P0[i * 3 + k] + t * (P0[j * 3 + k] - P0[i * 3 + k]); r[i * 3 + k] = R0[i * 3 + k] + t * (R0[j * 3 + k] - R0[i * 3 + k]); } v[i] = 0; }
  const mid = new Map<number, number>(), split = (a: number, b: number) => { const q = a < b ? a * 1e7 + b : b * 1e7 + a, h = mid.get(q); if (h !== undefined) return h; const t = v[a] / (v[a] - v[b]), m = p.length / 3; for (let k = 0; k < 3; k++) { p.push(p[a * 3 + k] + t * (p[b * 3 + k] - p[a * 3 + k])); r.push(r[a * 3 + k] + t * (r[b * 3 + k] - r[a * 3 + k])); } mid.set(q, m); return m; };
  const idx: number[] = [], tag: number[] = [], put = (a: number, b: number, c: number, side: number, T: number) => { if (side > 0 && mode === 'in') return; idx.push(a, b, c); tag.push(T); };
  for (let t = 0; t < s.idx.length; t += 3) {
    let a = s.idx[t], b = s.idx[t + 1], c = s.idx[t + 2]; const T = s.tag[t / 3], sg = (i: number) => (v[i] < 0 ? -1 : v[i] > 0 ? 1 : 0); let A = sg(a), B = sg(b), C = sg(c);
    if (A >= 0 && B >= 0 && C >= 0) { put(a, b, c, 1, T); continue; } if (A <= 0 && B <= 0 && C <= 0) { put(a, b, c, -1, T); continue; }
    if (A * B * C === 0) { while (A !== 0) { [a, b, c] = [b, c, a]; [A, B, C] = [B, C, A]; } const m = split(b, c); put(a, b, m, B, T); put(a, m, c, C, T); continue; }
    while (!(B === C)) { [a, b, c] = [b, c, a]; [A, B, C] = [B, C, A]; } // a stands alone
    const m = split(a, b), q = split(a, c); put(a, m, q, A, T); put(m, b, c, B, T); put(m, c, q, B, T);
  }
  return compact(p, r, idx, tag);
}
/** Only the largest connected piece. A body field that is open at the neck can leave a scrap of surface inside the garment. */
export function whole(s: Sheet): Sheet {
  const up = Int32Array.from({ length: s.p.length / 3 }, (_, i) => i), top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < s.idx.length; t += 3) { up[top(s.idx[t])] = top(s.idx[t + 1]); up[top(s.idx[t + 1])] = top(s.idx[t + 2]); }
  const size = new Map<number, number>(); for (const i of s.idx) size.set(top(i), (size.get(top(i)) ?? 0) + 1);
  const best = [...size].reduce((a, b) => (b[1] > a[1] ? b : a))[0], idx: number[] = [], tag: number[] = [];
  for (let t = 0; t < s.idx.length; t += 3) if (top(s.idx[t]) === best) { idx.push(s.idx[t], s.idx[t + 1], s.idx[t + 2]); tag.push(s.tag[t / 3]); }
  return compact(s.p, s.r, idx, tag);
}
/** Tag triangles by where they were cut from. */
export const tagBy = (s: Sheet, f: (x: number, y: number, z: number, was: number) => number) => { for (let t = 0; t < s.tag.length; t++) { const [a, b, c] = s.idx.subarray(t * 3, t * 3 + 3), m = (k: number) => (s.r[a * 3 + k] + s.r[b * 3 + k] + s.r[c * 3 + k]) / 3; s.tag[t] = f(m(0), m(1), m(2), s.tag[t]); } return s; };

/** One round of Loop subdivision; edges of the cloth follow their own cubic curve. */
export function subdivide(s: Sheet): Sheet {
  const n = s.p.length / 3, T = s.idx.length / 3, em = new Map<number, number>(), E: number[] = [], opp: number[] = [], key = (a: number, b: number) => (a < b ? a * 1e7 + b : b * 1e7 + a);
  const eid = (a: number, b: number, o: number) => { const k = key(a, b), h = em.get(k); if (h === undefined) { em.set(k, E.length / 2); E.push(a, b); opp.push(o, -1); return E.length / 2 - 1; } opp[h * 2 + 1] = o; return h; };
  const te = new Uint32Array(T * 3); for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) te[t * 3 + k] = eid(s.idx[t * 3 + k], s.idx[t * 3 + (k + 1) % 3], s.idx[t * 3 + (k + 2) % 3]);
  const ne = E.length / 2, P = new Float64Array((n + ne) * 3), R = new Float64Array((n + ne) * 3), nb = neighbours(s), rim: number[][] = Array.from({ length: n }, () => []);
  for (let e = 0; e < ne; e++) if (opp[e * 2 + 1] < 0) { rim[E[e * 2]].push(E[e * 2 + 1]); rim[E[e * 2 + 1]].push(E[e * 2]); }
  for (const [src, dst] of [[s.p, P], [s.r, R]] as const) {
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const v = src[i * 3 + k]; if (rim[i].length) { dst[i * 3 + k] = rim[i].length === 2 ? 0.75 * v + 0.125 * (src[rim[i][0] * 3 + k] + src[rim[i][1] * 3 + k]) : v; continue; }
      const N = nb[i], m = N.length, b = m === 3 ? 3 / 16 : 3 / (8 * m); let q = 0; for (const j of N) q += src[j * 3 + k]; dst[i * 3 + k] = v * (1 - m * b) + b * q;
    }
    for (let e = 0; e < ne; e++) for (let k = 0; k < 3; k++) { const a = src[E[e * 2] * 3 + k], b = src[E[e * 2 + 1] * 3 + k]; dst[(n + e) * 3 + k] = opp[e * 2 + 1] < 0 ? (a + b) / 2 : 0.375 * (a + b) + 0.125 * (src[opp[e * 2] * 3 + k] + src[opp[e * 2 + 1] * 3 + k]); }
  }
  const idx = new Uint32Array(T * 12), tag = new Uint8Array(T * 4);
  for (let t = 0; t < T; t++) { const [a, b, c] = s.idx.subarray(t * 3, t * 3 + 3), x = n + te[t * 3], y = n + te[t * 3 + 1], z = n + te[t * 3 + 2]; idx.set([a, x, z, x, b, y, z, y, c, x, y, z], t * 12); tag.fill(s.tag[t], t * 4, t * 4 + 4); }
  return { p: P, r: R, idx, tag };
}
export function normals(p: ArrayLike<number>, idx: Uint32Array): Float64Array {
  const n = new Float64Array(p.length);
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { n[i] += x; n[i + 1] += y; n[i + 2] += z; } }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
/** Directed boundary edges, a -> b with the cloth on the left. */
export function rims(s: Sheet): [number, number][] { const m = new Map<number, [number, number]>(); for (let t = 0; t < s.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = s.idx[t + k], b = s.idx[t + (k + 1) % 3], r = b * 1e7 + a; if (m.has(r)) m.delete(r); else m.set(a * 1e7 + b, [a, b]); } return [...m.values()]; }
/** Distance along the cloth from a set of vertices (Dijkstra, good to a few per cent), capped. */
export function reach(s: Sheet, from: Iterable<number>, cap: number): Float64Array {
  const n = s.p.length / 3, d = new Float64Array(n).fill(cap), nb = neighbours(s); let front = [...new Set(from)]; for (const i of front) d[i] = 0;
  while (front.length) { const next = new Set<number>(); for (const i of front) for (const j of nb[i]) { const e = d[i] + Math.hypot(s.r[i * 3] - s.r[j * 3], s.r[i * 3 + 1] - s.r[j * 3 + 1], s.r[i * 3 + 2] - s.r[j * 3 + 2]); if (e < d[j] - 1e-6) { d[j] = e; next.add(j); } } front = [...next]; }
  return d;
}
/** Move the cloth along its own normals. */
export const puff = (s: Sheet, h: Fn): Sheet => { const n = normals(s.p, s.idx), p = s.p.slice(); for (let i = 0; i < p.length; i += 3) { const v = h(s.r[i], s.r[i + 1], s.r[i + 2]); p[i] += n[i] * v; p[i + 1] += n[i + 1] * v; p[i + 2] += n[i + 2] * v; } return { ...s, p }; };
/** Light smoothing that does not shrink (Taubin). The place on the pattern is smoothed with it, or prints would wobble. Edges only move along with their own neighbours on the edge, `rim` rounds of it. */
export function smooth(s: Sheet, rounds: number, amt = 0.5, rim = 0): Sheet {
  const nb = neighbours(s), n = s.p.length / 3, hold: number[][] = Array.from({ length: n }, () => []), p = s.p.slice(), r = s.r.slice(), q = p.slice(); for (const [a, b] of rims(s)) { hold[a].push(b); hold[b].push(a); }
  const go = (d: Float64Array, w: number, pick: (i: number) => number[] | null) => { q.set(d); for (let i = 0; i < n; i++) { const N = pick(i); if (!N?.length) continue; for (let k = 0; k < 3; k++) { let v = 0; for (const j of N) v += d[j * 3 + k]; q[i * 3 + k] = d[i * 3 + k] + w * (v / N.length - d[i * 3 + k]); } } d.set(q); };
  for (let it = 0; it < rim * 2; it++) go(p, it & 1 ? -0.51 : 0.5, i => (hold[i].length === 2 ? hold[i] : null));
  for (let it = 0; it < rounds * 2; it++) { const w = it & 1 ? -amt * 1.04 : amt, inside = (i: number) => (hold[i].length ? null : nb[i]); go(p, w, inside); go(r, w, inside); }
  return { ...s, p, r };
}

/** Press the cloth flat where near(x, y, z) says so (0..1): a stitched hem or collar runs in one clean curve, whatever the folds above it do. */
export function press(s: Sheet, near: Fn, rounds: number): Sheet {
  const nb = neighbours(s), n = nb.length, rim: number[][] = Array.from({ length: n }, () => []), p = s.p.slice(), q = p.slice(), w = new Float64Array(n); for (const [a, b] of rims(s)) { rim[a].push(b); rim[b].push(a); } for (let i = 0; i < n; i++) w[i] = 0.6 * clamp(near(s.r[i * 3], s.r[i * 3 + 1], s.r[i * 3 + 2]));
  for (let it = 0; it < rounds; it++) { for (let i = 0; i < n; i++) { if (!w[i]) continue; const N = rim[i].length ? rim[i] : nb[i]; for (let k = 0; k < 3; k++) { let v = 0; for (const j of N) v += p[j * 3 + k]; q[i * 3 + k] = p[i * 3 + k] + w[i] * (v / N.length - p[i * 3 + k]); } } p.set(q); }
  return { ...s, p };
}
/** Finished surface ready for simplification. */
/** rim: 1 on a free edge of the cloth, 2 on the rounded lip between its two faces. Neither may be simplified away: the lip is thinner than the error allowed elsewhere. */
export interface Solid { pos: number[]; nor: number[]; rest: number[]; edge: number[]; mat: number[]; idx: number[]; rim?: number[] }
export interface Thick { th: number; lift?: number | Fn; inside?: number | Fn; inner?: number; hem?: number; edgeOf?: Fn; rough?: Fn /* above 0: an edge nobody sees, free to be simplified */ }
/**
 * Give a sheet thickness: outer face raised by `lift`, a rounded lip at every free edge, and as much lining as can be seen (`inside`, metres in from the edge).
 * hem > 0 turns the edge over: the last few millimetres are a doubled, slightly prouder band.
 */
export function thicken(s: Sheet, o: Thick): Solid {
  const n = s.p.length / 3, N = normals(s.p, s.idx), E = rims(s), B = new Map<number, [number, number, number]>(), lift = (i: number) => (typeof o.lift === 'function' ? o.lift(s.r[i * 3], s.r[i * 3 + 1], s.r[i * 3 + 2]) : o.lift ?? 0);
  // Direction off the edge, in the cloth's own plane.
  for (const [a, b] of E) { const ex = s.p[b * 3] - s.p[a * 3], ey = s.p[b * 3 + 1] - s.p[a * 3 + 1], ez = s.p[b * 3 + 2] - s.p[a * 3 + 2]; for (const i of [a, b]) { const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], v = B.get(i) ?? [0, 0, 0]; v[0] += ey * nz - ez * ny; v[1] += ez * nx - ex * nz; v[2] += ex * ny - ey * nx; B.set(i, v); } }
  for (const v of B.values()) { const l = Math.hypot(...v) || 1; v[0] /= l; v[1] /= l; v[2] /= l; }
  const D = reach(s, B.keys(), 0.12), rim: number[] = [], out: Solid = { pos: [], nor: [], rest: [], edge: [], mat: [], idx: [], rim }, th = o.th, th0 = th;
  const put = (i: number, h: number, b: number, nn: number, nb: number, mat: number, edge = D[i]) => { const v = B.get(i) ?? [0, 0, 0], k = out.pos.length / 3; for (let q = 0; q < 3; q++) { out.pos.push(s.p[i * 3 + q] + N[i * 3 + q] * h + v[q] * b); out.nor.push(N[i * 3 + q] * nn + v[q] * nb); out.rest.push(s.r[i * 3 + q]); } out.edge.push(edge); out.mat.push(mat); rim.push(o.rough && o.rough(s.r[i * 3], s.r[i * 3 + 1], s.r[i * 3 + 2]) > 0 ? 0 : b ? 2 : B.has(i) ? 1 : 0); return k; };
  const top = (i: number) => { let h = lift(i); if (o.hem) { const u = D[i] / o.hem; if (u < 1.25) h += 0.0011 * (1 - clamp((u - 0.9) / 0.35) ** 2); } return h; };
  const vm = new Map<number, number>(), outer = (i: number, m: number) => { const k = i * 64 + m, h = vm.get(k); if (h !== undefined) return h; const v = put(i, top(i), 0, 1, 0, m); vm.set(k, v); return v; };
  const rimTag = new Map<number, number>();
  for (let t = 0; t < s.tag.length; t++) { const m = s.tag[t], [a, b, c] = s.idx.subarray(t * 3, t * 3 + 3); out.idx.push(outer(a, m), outer(b, m), outer(c, m)); for (const [u, v] of [[a, b], [b, c], [c, a]]) rimTag.set(u * 1e7 + v, m); }
  const ring = new Map<number, number[]>(), arc = th0 > 0.003 ? [[0.5, 0.87], [1, 0], [0.5, -0.87]] : [[0.9, 0]], lipOf = (i: number, m: number) => { const k = i * 64 + m, h = ring.get(k); if (h) return h; const H = top(i), r = th / 2 + (o.hem ? 0.0006 : 0), v = [outer(i, m), ...arc.map(([b, c]) => put(i, H - r + r * c * 1.05, r * b, c, b, m, 0))]; ring.set(k, v); return v; };
  const im = new Map<number, number>(), inner = o.inner ?? 0, under = (i: number, m: number) => { const h = im.get(i); if (h !== undefined) return h; const v = put(i, top(i) - th - 0.0035 * clamp(D[i] / 0.02), 0, -1, 0, inner || m); im.set(i, v); return v; }; // the lining draws away from the face, or the two would cross once both are simplified
  const cm = new Map<number, number>(), close = (i: number, m: number) => { const k = i * 64 + m, h = cm.get(k); if (h !== undefined) return h; const v = put(i, top(i) - th, 0, -1, 0, m); if (rim[v]) rim[v] = 2; cm.set(k, v); return v; }; // the lip closes in its own colour: a triangle shared with the lining would show as a tooth
  for (const [a, b] of E) { const m = rimTag.get(a * 1e7 + b)!, u = lipOf(a, m), v = lipOf(b, m); for (let k = 0; k < arc.length; k++) out.idx.push(u[k], u[k + 1], v[k], v[k], u[k + 1], v[k + 1]); const x = close(a, m), y = close(b, m), l = arc.length; out.idx.push(u[l], x, v[l], v[l], x, y); }
  const depth = (i: number) => (typeof o.inside === 'function' ? o.inside(s.r[i * 3], s.r[i * 3 + 1], s.r[i * 3 + 2]) : o.inside ?? 0);
  for (let t = 0; t < s.tag.length; t++) { const [a, b, c] = s.idx.subarray(t * 3, t * 3 + 3); if (Math.min(D[a] - depth(a), D[b] - depth(b), D[c] - depth(c)) < 0) out.idx.push(under(a, s.tag[t]), under(c, s.tag[t]), under(b, s.tag[t])); }
  return out;
}
/** A grid surface from a function of (u, v) in 0..1; wraps in u when closed. */
export function grid(nu: number, nv: number, f: (u: number, v: number) => readonly [number, number, number], closed = true, tag = 0): Sheet {
  const p: number[] = [], idx: number[] = [], U = closed ? nu : nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i < U; i++) p.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * U + i, b = j * U + (i + 1) % U, c = a + U, d = b + U; idx.push(a, b, d, a, d, c); }
  return { p: new Float64Array(p), r: new Float64Array(p), idx: new Uint32Array(idx), tag: new Uint8Array(idx.length / 3).fill(tag) };
}
export const mirrorSheet = (s: Sheet): Sheet => { const m = (a: Float64Array) => a.map((v, i) => (i % 3 ? v : -v)), idx = s.idx.slice(); for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; } return { p: m(s.p), r: m(s.r), idx, tag: s.tag.slice() }; };
export function merge(...l: Sheet[]): Sheet { const p: number[] = [], r: number[] = [], idx: number[] = [], tag: number[] = []; for (const s of l) { const o = p.length / 3; for (const v of s.p) p.push(v); for (const v of s.r) r.push(v); for (const i of s.idx) idx.push(i + o); for (const t of s.tag) tag.push(t); } return { p: new Float64Array(p), r: new Float64Array(r), idx: new Uint32Array(idx), tag: new Uint8Array(tag) }; }
export function mergeSolid(...l: Solid[]): Solid { const o: Solid = { pos: [], nor: [], rest: [], edge: [], mat: [], idx: [] }; for (const s of l) { const b = o.pos.length / 3; for (const k of ['pos', 'nor', 'rest', 'edge', 'mat'] as const) for (const v of s[k]) o[k].push(v); for (const i of s.idx) o.idx.push(i + b); } return o; }
/** Swept tube along a path: laces, cords, straps. Section is an ellipse w across, h off the surface. */
export function sweep(pts: readonly (readonly [number, number, number])[], w: number | ((t: number) => number), h: number | ((t: number) => number), up: readonly (readonly [number, number, number])[] | null, mat: number, seg = 8, closed = false): Solid {
  const o: Solid = { pos: [], nor: [], rest: [], edge: [], mat: [], idx: [] }, n = pts.length, at = (i: number) => pts[closed ? (i + n) % n : clamp(i, 0, n - 1)], val = (q: number | ((t: number) => number), t: number) => (typeof q === 'number' ? q : q(t));
  let px = 0, py = 1, pz = 0;
  for (let i = 0; i < n; i++) {
    const a = at(i - 1), b = at(i + 1); let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; if (up) [px, py, pz] = up[i];
    let d = px * tx + py * ty + pz * tz; if (!up && i === 0 && Math.abs(d) > 0.9) { px = 1; py = 0; d = tx; } px -= d * tx; py -= d * ty; pz -= d * tz; const m = Math.hypot(px, py, pz) || 1; px /= m; py /= m; pz /= m; const sx = ty * pz - tz * py, sy = tz * px - tx * pz, sz = tx * py - ty * px, t = i / (n - 1), W = val(w, t), H = val(h, t);
    for (let k = 0; k < seg; k++) { const q = (k / seg) * Math.PI * 2, c = Math.cos(q), u = Math.sin(q); o.pos.push(pts[i][0] + sx * c * W + px * u * H, pts[i][1] + sy * c * W + py * u * H, pts[i][2] + sz * c * W + pz * u * H); const nx = sx * c * H + px * u * W, ny = sy * c * H + py * u * W, nz = sz * c * H + pz * u * W, L = Math.hypot(nx, ny, nz) || 1; o.nor.push(nx / L, ny / L, nz / L); o.rest.push(pts[i][0], pts[i][1], pts[i][2]); o.edge.push(0.06); o.mat.push(mat); }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg, c = ((i + 1) % n) * seg + k, d = ((i + 1) % n) * seg + (k + 1) % seg; o.idx.push(a, d, b, a, c, d); }
  if (!closed) for (const e of [0, n - 1]) for (let k = 1; k < seg - 1; k++) { const b = e * seg; if (e) o.idx.push(b, b + k, b + k + 1); else o.idx.push(b, b + k + 1, b + k); }
  // Make sure faces look outwards whatever the frame did.
  { const [a, b, c] = o.idx, P = (i: number, k: number) => o.pos[i * 3 + k], ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2), vx = P(c, 0) - P(a, 0), vy = P(c, 1) - P(a, 1), vz = P(c, 2) - P(a, 2), d = (uy * vz - uz * vy) * o.nor[a * 3] + (uz * vx - ux * vz) * o.nor[a * 3 + 1] + (ux * vy - uy * vx) * o.nor[a * 3 + 2]; if (d < 0) for (let t = 0; t < o.idx.length; t += 3) { const q = o.idx[t + 1]; o.idx[t + 1] = o.idx[t + 2]; o.idx[t + 2] = q; } }
  return o;
}

/* ------------------------------------------------ strips along an edge */
interface Pt { p: number[]; r: number[]; n: number[] }
/** Closed curves where g = level on the sheet, as evenly walked points. */
export function contours(s: Sheet, g: Fn, level: number, N = normals(s.p, s.idx)): Pt[][] {
  const n = s.p.length / 3, v = new Float64Array(n); for (let i = 0; i < n; i++) { v[i] = g(s.r[i * 3], s.r[i * 3 + 1], s.r[i * 3 + 2]) - level; if (v[i] === 0) v[i] = 1e-9; }
  const pts = new Map<number, Pt>(), next = new Map<number, number[]>(), key = (a: number, b: number) => (a < b ? a * 1e7 + b : b * 1e7 + a);
  const at = (a: number, b: number) => { const k = key(a, b); if (!pts.has(k)) { const t = v[a] / (v[a] - v[b]), m = (q: Float64Array) => [0, 1, 2].map(c => q[a * 3 + c] + t * (q[b * 3 + c] - q[a * 3 + c])); pts.set(k, { p: m(s.p), r: m(s.r), n: m(N) }); } return k; }, tie = (a: number, b: number) => { (next.get(a) ?? next.set(a, []).get(a)!).push(b); (next.get(b) ?? next.set(b, []).get(b)!).push(a); };
  for (let t = 0; t < s.idx.length; t += 3) { const e: number[] = []; for (let k = 0; k < 3; k++) { const a = s.idx[t + k], b = s.idx[t + (k + 1) % 3]; if (v[a] < 0 !== v[b] < 0) e.push(at(a, b)); } if (e.length === 2) tie(e[0], e[1]); }
  const seen = new Set<number>(), out: Pt[][] = [];
  for (const k0 of pts.keys()) { if (seen.has(k0)) continue; let ends = k0; { const st = [k0], sq = new Set([k0]); while (st.length) { const q = st.pop()!; if ((next.get(q)?.length ?? 0) === 1) ends = q; for (const w of next.get(q) ?? []) if (!sq.has(w)) { sq.add(w); st.push(w); } } } const loop: Pt[] = []; let k: number | undefined = ends; while (k !== undefined) { seen.add(k); loop.push(pts.get(k)!); k = next.get(k)?.find(q => !seen.has(q)); } if (loop.length > 5) out.push(loop); }
  return out;
}
/** The sheet's real free edges that belong to the opening g = 0 (smoothing moves them a hair off the drawn line). */
export function rimLoops(s: Sheet, g: Fn, N: Float64Array, tol = 0.011): Pt[][] {
  const near = (i: number) => Math.abs(g(s.r[i * 3], s.r[i * 3 + 1], s.r[i * 3 + 2])) < tol, next = new Map<number, number[]>(), tie = (a: number, b: number) => (next.get(a) ?? next.set(a, []).get(a)!).push(b); for (const [a, b] of rims(s)) if (near(a) && near(b)) { tie(a, b); tie(b, a); }
  const seen = new Set<number>(), out: Pt[][] = []; for (const pass of [1, 2]) for (const [k0, l] of next) { if (seen.has(k0) || (pass === 1 && l.length !== 1)) continue; const loop: Pt[] = []; let k: number | undefined = k0; while (k !== undefined) { seen.add(k); const m = (q: Float64Array) => [q[k! * 3], q[k! * 3 + 1], q[k! * 3 + 2]]; loop.push({ p: m(s.p), r: m(s.r), n: m(N) }); k = next.get(k)!.find(q => !seen.has(q)); } if (loop.length > 5) out.push(loop); }
  return out;
}
const mixPt = (a: Pt, b: Pt, t: number): Pt => { const m = (u: number[], w: number[]) => u.map((q, i) => q + (w[i] - q) * t); return { p: m(a.p, b.p), r: m(a.r, b.r), n: m(a.n, b.n) }; };
const gapOf = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Evenly spaced points round a loop, lightly smoothed. */
function walk(loop: Pt[], count: number, closed: boolean): Pt[] {
  const L = closed ? [...loop, loop[0]] : loop, d = [0]; for (let i = 1; i < L.length; i++) d.push(d[i - 1] + gapOf(L[i].p, L[i - 1].p)); const total = d[d.length - 1], out: Pt[] = []; let j = 0, n = closed ? count : count + 1;
  for (let i = 0; i < n; i++) { const t = (i / count) * total; while (j < d.length - 2 && d[j + 1] < t) j++; out.push(mixPt(L[j], L[j + 1], (t - d[j]) / (d[j + 1] - d[j] || 1))); }
  for (let it = 0; it < 2; it++) { const c = out.map(q => q); for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) out[i] = mixPt(c[i], mixPt(c[(i + n - 1) % n], c[(i + 1) % n], 0.5), 0.35); }
  return out;
}
const nearest = (L: Pt[], q: Pt, closed: boolean): Pt => { let bd = 1e9, bi = 0, bt = 0; for (let i = 0; i < L.length - (closed ? 0 : 1); i++) { const a = L[i].r, b = L[(i + 1) % L.length].r, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((q.r[0] - a[0]) * dx + (q.r[1] - a[1]) * dy + (q.r[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1)), d = Math.hypot(q.r[0] - a[0] - dx * t, q.r[1] - a[1] - dy * t, q.r[2] - a[2] - dz * t); if (d < bd) { bd = d; bi = i; bt = t; } } return mixPt(L[bi], L[(bi + 1) % L.length], bt); };
/**
 * Band along the edge where g = 0, reaching w into the cloth. rows: how many steps across. Wraps round the free edge and lines the inside.
 * lift: how proud of the cloth it sits; stretch pushes the free edge outwards (collars that stand).
 */
export interface Band { w: number; th: number; lift: number; mat: number | ((r: number[]) => number); inner?: number; pitch?: number; rows?: number; from?: number; deep?: number; round?: number; stand?: (r: number[], k: number) => number[]; both?: boolean }
export function band(s: Sheet, g: Fn, o: Band): Solid {
  const N = normals(s.p, s.idx), rows = o.rows ?? 3, e0 = o.from ?? 0.0006, levels = Array.from({ length: rows + 1 }, (_, i) => (i ? contours(s, g, e0 + (o.w - e0) * (i / rows), N) : rimLoops(s, g, N))), out: Solid = { pos: [], nor: [], rest: [], edge: [], mat: [], idx: [] };
  for (const base of levels[0]) {
    const closed = gapOf(base[0].r, base[base.length - 1].r) < 0.02, len = base.reduce((a, q, i) => a + (i ? gapOf(q.p, base[i - 1].p) : 0), 0); if (len < 0.03) continue; const cols = Math.max(6, Math.round(len / (o.pitch ?? 0.0115))), first = walk(base, cols, closed), grid0: Pt[][] = [first];
    for (let j = 1; j <= rows; j++) { const cand = levels[j]; if (!cand.length) break; let best = cand[0], bd = 1e9; for (const c of cand) { let d = 0; for (let i = 0; i < first.length; i += 6) d += gapOf(nearest(c, first[i], closed).r, first[i].r); if (d < bd) { bd = d; best = c; } } const line = first.map(q => nearest(best, q, closed)); for (let it = 0; it < 1; it++) { const c = line.slice(), n = line.length; for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) line[i] = mixPt(c[i], mixPt(c[(i + n - 1) % n], c[(i + 1) % n], 0.5), 0.5); } grid0.push(line); }
    const R = grid0.length - 1, th = o.th, H = o.lift, r = th / 2, n = first.length, prof: { j: number; h: number; b: number }[] = [], lip = o.round ?? 0.85;
    // From the sewn edge (tucked just under the cloth), over the face, round the free edge, back up the inside.
    prof.push({ j: R, h: -0.0014, b: -0.0012 }, { j: R, h: H * 0.75, b: -0.0008 }); if (R > 0) prof.push({ j: R, h: H, b: 0.0012 }); for (let j = R - 1; j >= 0; j--) prof.push({ j, h: H, b: j === 0 ? 0 : 0 }); if (o.both) { /* patches have the same lip all round */ }
    prof.push({ j: 0, h: H - r * (1 - 0.72), b: r * 0.72 * lip }, { j: 0, h: H - r, b: r * lip }, { j: 0, h: H - r * 1.72, b: r * 0.72 * lip }, { j: 0, h: H - th, b: 0 }); for (let j = 1; j <= R; j++) prof.push({ j, h: H - th, b: 0 });
    const at = out.pos.length / 3, nr = prof.length;
    for (const q of prof) for (let i = 0; i < n; i++) {
      const c = grid0[q.j][i], other = grid0[q.j === 0 ? Math.min(1, R) : q.j - 1][i], sg = q.j === 0 ? 1 : -1; let bx = (c.p[0] - other.p[0]) * sg, by = (c.p[1] - other.p[1]) * sg, bz = (c.p[2] - other.p[2]) * sg; const l = Math.hypot(bx, by, bz) || 1; bx /= l; by /= l; bz /= l; const nl = Math.hypot(...c.n) || 1, off = o.stand?.(c.r, 1 - q.j / Math.max(1, R)) ?? [0, 0, 0];
      out.pos.push(c.p[0] + (c.n[0] / nl) * q.h + bx * q.b + off[0], c.p[1] + (c.n[1] / nl) * q.h + by * q.b + off[1], c.p[2] + (c.n[2] / nl) * q.h + bz * q.b + off[2]); out.nor.push(0, 0, 0); out.rest.push(...c.r); out.edge.push(q.j === 0 ? 0 : e0 + (o.w - e0) * (q.j / rows)); out.mat.push(prof.indexOf(q) > nr - R - 1 && o.inner ? o.inner : typeof o.mat === 'number' ? o.mat : o.mat(c.r));
    }
    const m0 = out.idx.length, wrap = closed ? n : n - 1; for (let k = 0; k < nr - 1; k++) for (let i = 0; i < wrap; i++) { const a = at + k * n + i, b = at + k * n + (i + 1) % n; out.idx.push(a, b, a + n, b, b + n, a + n); }
    // Orient so the face looks along the cloth's normal.
    { let d = 0; const P = (v: number, k: number) => out.pos[v * 3 + k]; for (let t = m0; t < m0 + Math.max(1, R) * wrap * 6; t += 6) { const [u, v, w] = [out.idx[t], out.idx[t + 1], out.idx[t + 2]], c = grid0[0][(u - at) % n].n, ux = P(v, 0) - P(u, 0), uy = P(v, 1) - P(u, 1), uz = P(v, 2) - P(u, 2), vx = P(w, 0) - P(u, 0), vy = P(w, 1) - P(u, 1), vz = P(w, 2) - P(u, 2); d += (uy * vz - uz * vy) * c[0] + (uz * vx - ux * vz) * c[1] + (ux * vy - uy * vx) * c[2]; }
      if (d < 0) for (let q = m0; q < out.idx.length; q += 3) { const z = out.idx[q + 1]; out.idx[q + 1] = out.idx[q + 2]; out.idx[q + 2] = z; } }
  }
  const nn = normals(out.pos, new Uint32Array(out.idx)); out.nor = Array.from(nn); return out;
}
/** Plain sheet with an inside but no lip: for cloth whose every edge is finished by a band. */
export function lined(s: Sheet, o: { th: number; lift?: Fn; inside?: Fn; inner?: number }): Solid {
  const N = normals(s.p, s.idx), E = rims(s), D = reach(s, E.flat(), 0.12), out: Solid = { pos: [], nor: [], rest: [], edge: [], mat: [], idx: [] }, vm = new Map<number, number>();
  const put = (i: number, h: number, sg: number, m: number, k: number) => { const q = vm.get(k); if (q !== undefined) return q; const v = out.mat.length; for (let c = 0; c < 3; c++) { out.pos.push(s.p[i * 3 + c] + N[i * 3 + c] * h); out.nor.push(N[i * 3 + c] * sg); out.rest.push(s.r[i * 3 + c]); } out.edge.push(D[i]); out.mat.push(m); vm.set(k, v); return v; }, lift = (i: number) => o.lift?.(s.r[i * 3], s.r[i * 3 + 1], s.r[i * 3 + 2]) ?? 0;
  for (let t = 0; t < s.tag.length; t++) { const m = s.tag[t], q = [...s.idx.subarray(t * 3, t * 3 + 3)]; out.idx.push(...q.map(i => put(i, lift(i), 1, m, i * 128 + m))); if (o.inside && q.some(i => D[i] < o.inside!(s.r[i * 3], s.r[i * 3 + 1], s.r[i * 3 + 2]))) { const [a, b, c] = q.map(i => put(i, lift(i) - o.th, -1, o.inner ?? m, i * 128 + 64 + (o.inner ?? m))); out.idx.push(a, c, b); } }
  return out;
}
