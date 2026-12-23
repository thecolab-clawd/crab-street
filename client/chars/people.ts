// One body, many people. A look picks a build, a face and features; their morphs add up to one displacement of the shared body,
// and everything worn or grown on it (kit, hair, beards) is carried along by the skin next to it.
import * as THREE from 'three';
import type { Appearance } from '../../shared/types.ts';
import { getHuman, type Human, type Part } from './pack.ts';
import { B, BONES, MAT, NB, NX } from './rig.ts';

export const sexOf = (l: Appearance): 'm' | 'f' => l.sex ?? (l.species === 'human' && l.body === 'curvy' ? 'f' : 'm');
export interface Person { D: Float32Array; pos: Float32Array; nor: Float32Array; joints: Float32Array; native: Float32Array; inverses: THREE.Matrix4[]; eyes: THREE.Vector4[]; /** head size against the reference */ k: number; height: number; /** half width and half depth, dressed: hips, then chest */ girth: [number, number, number, number] }

const faceOf = (l: Appearance) => Math.min(getHuman().faces - 1, Math.max(0, l.head | 0));
export function makePerson(l: Appearance): Person {
  const h = getHuman(), sex = sexOf(l), body = l.species === 'dave' ? 'tall' : l.body, b = h.build(`${sex}-${body}`), ref = h.build('m-athletic'), k = b.k / ref.k, D = new Float32Array(h.n * 3);
  const add = (name: string, w: number) => { const m = w ? h.morph(name) : null; if (m) for (let i = 0; i < m.at.length; i++) { const o = m.at[i] * 3; D[o] += m.d[i * 3] * w; D[o + 1] += m.d[i * 3 + 1] * w; D[o + 2] += m.d[i * 3 + 2] * w; } };
  add(`body-${sex}-${body}`, 1); add(`face-${sex}-${faceOf(l)}`, k); add('nose-' + l.nose, k); add('mouth-' + l.mouth, k); add('eyes-' + l.eyes, k); add('age-' + sex, k * (l.age ?? 0));
  const pos = new Float32Array(h.n * 3), S = h.eyes, per = (h.n - S - 2) / 2, r = h.eyeR * k; for (let i = 0; i < (S + 2) * 3; i++) pos[i] = h.pos[i] + D[i];
  for (const s of [0, 1]) for (let i = 0; i < per; i++) { const o = (S + 2 + s * per + i) * 3; for (let q = 0; q < 3; q++) pos[o + q] = pos[(S + s) * 3 + q] + h.pos[o + q] * r; }
  // Skeleton: the build's own, with the eyes wherever this face has them.
  const native = b.native.slice(), joints = b.rest.slice(), inverses: THREE.Matrix4[] = [], H = B.head;
  for (const [s, t] of [[0, 'L'], [1, 'R']] as const) for (const n of ['eye', 'lidU', 'lidD']) { const i = B[n + t]; for (let q = 0; q < 3; q++) { native[i * 3 + q] = pos[(S + s) * 3 + q]; joints[i * 3 + q] = joints[H * 3 + q] + native[i * 3 + q] - native[H * 3 + q]; } }
  for (let i = 0; i < NB; i++) { const R = b.R.subarray(i * 9, i * 9 + 9), [x, y, z] = native.subarray(i * 3, i * 3 + 3); inverses.push(new THREE.Matrix4().set(R[0], R[1], R[2], -(R[0] * x + R[1] * y + R[2] * z), R[3], R[4], R[5], -(R[3] * x + R[4] * y + R[5] * z), R[6], R[7], R[8], -(R[6] * x + R[7] * y + R[8] * z), 0, 0, 0, 1)); }
  return { D, pos, nor: normals(h, pos), joints, native, inverses, eyes: [0, 1].map(s => new THREE.Vector4(pos[(S + s) * 3], pos[(S + s) * 3 + 1], pos[(S + s) * 3 + 2], r)), k, height: b.size, girth: girth(h, pos, native) };
}
const LIMB = new Set(['uarm', 'dlt', 'elb', 'farm', 'ftw', 'hand', 'idx1', 'idx2', 'fin1', 'fin2', 'thumb', 'shin', 'kne', 'foot', 'toe'].flatMap(n => [B[n + 'L'], B[n + 'R']]));
function girth(h: Human, p: Float32Array, j: Float32Array): Person['girth'] {
  const o: Person['girth'] = [0, 0, 0, 0]; [[j[B.hips * 3 + 1] - 0.03, 0], [j[B.chest * 3 + 1] + 0.13, 2]].forEach(([y, k]) => { let x = 0, lo = 9, hi = -9; for (let i = 0; i < 13380; i++) { if (Math.abs(p[i * 3 + 1] - y) > 0.03 || LIMB.has(h.bi[i * 4])) continue; x = Math.max(x, Math.abs(p[i * 3])); lo = Math.min(lo, p[i * 3 + 2]); hi = Math.max(hi, p[i * 3 + 2]); } o[k] = x + 0.012; o[k + 1] = (hi - lo) / 2 + 0.012; }); return o;
}
/** Skin normals come from the whole skin, including what a level of detail or a shirt leaves out. */
function normals(h: Human, p: Float32Array): Float32Array {
  const n = new Float32Array(h.n * 3), add = (idx: Uint32Array) => { for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (const v of [a, b, c]) { n[v] += x; n[v + 1] += y; n[v + 2] += z; } } };
  add(h.skin); const l0 = h.lods[0]; add((extra ??= l0.filter((_, i) => { const m = h.mat[l0[i - (i % 3)]], v = l0[i - (i % 3)]; return v >= 13380 || (m !== MAT.skin && m !== MAT.mouth); })));
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n;
}
let extra: Uint32Array | null = null;

/* ------------------------------------------------ carrying things on the body */
const K = 8, CELL = 0.03;
interface Hold { at: Uint16Array; w: Float32Array; d: Float32Array /* how far off the skin it sat, along the normal of the nearest point */ }
const holds = new WeakMap<Part, Hold>(); let grid: Map<number, number[]> | null = null, headGrid = new Map<number, number[]>(), gridOf: Human | null = null, refNor: Float32Array | null = null;
const key = (i: number, j: number, k: number) => i + 256 + 512 * (j + 64 + 512 * (k + 256));
function near(h: Human) {
  if (grid && gridOf === h) return grid; grid = new Map(); headGrid = new Map(); gridOf = h; refNor = normals(h, h.pos); const F = Math.floor;
  for (let i = 0; i < 13380; i++) { if (h.mat[i] !== MAT.skin) continue; const q = key(F(h.pos[i * 3] / CELL), F(h.pos[i * 3 + 1] / CELL), F(h.pos[i * 3 + 2] / CELL)), l = grid.get(q); if (l) l.push(i); else grid.set(q, [i]); if (h.bi[i * 4] === B.head) { const m = headGrid.get(q); if (m) m.push(i); else headGrid.set(q, [i]); } } return grid;
}
function hold(p: Part): Hold {
  const hit = holds.get(p); if (hit) return hit; const h = getHuman(), all = near(h), g = /^(hair|hat|glasses|mask)-/.test(p.name) ? headGrid /* a tail must not follow the back it hangs over */ : all, F = Math.floor, o: Hold = { at: new Uint16Array(p.n * K), w: new Float32Array(p.n * K), d: new Float32Array(p.n) }, ds = new Float32Array(K), is = new Int32Array(K);
  for (let v = 0; v < p.n; v++) {
    const x = p.pos[v * 3], y = p.pos[v * 3 + 1], z = p.pos[v * 3 + 2], a = F(x / CELL), b = F(y / CELL), c = F(z / CELL); ds.fill(99);
    for (let r = 0; r < 12; r++) { if (ds[K - 1] < ((r - 1) * CELL) ** 2) break; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k += Math.abs(i) === r || Math.abs(j) === r ? 1 : Math.max(1, 2 * r)) { const l = g.get(key(a + i, b + j, c + k)); if (l) for (const q of l) { const d = (h.pos[q * 3] - x) ** 2 + (h.pos[q * 3 + 1] - y) ** 2 + (h.pos[q * 3 + 2] - z) ** 2; if (d >= ds[K - 1]) continue; let e = K - 1; while (e > 0 && ds[e - 1] > d) { ds[e] = ds[e - 1]; is[e] = is[e - 1]; e--; } ds[e] = d; is[e] = q; } } }
    const s2 = Math.max(ds[0], 1e-5) * 1.6 + 6e-5; let sum = 0; for (let e = 0; e < K; e++) sum += o.w[v * K + e] = Math.exp(-(ds[e] - ds[0]) / s2) * (1 - 0.999 * Math.min(1, ds[e] / (ds[K - 1] + 1e-9)) ** 2); for (let e = 0; e < K; e++) { o.w[v * K + e] /= sum; o.at[v * K + e] = is[e]; }
    const n = is[0] * 3; o.d[v] = (x - h.pos[n]) * refNor![n] + (y - h.pos[n + 1]) * refNor![n + 1] + (z - h.pos[n + 2]) * refNor![n + 2];
  }
  holds.set(p, o); return o;
}
/** Who is next to whom in a piece of cloth; vertices split by a change of colour count as one. */
const webs = new WeakMap<Part, { same: Uint16Array; at: Uint32Array; to: Uint16Array }>();
function web(p: Part) {
  const hit = webs.get(p); if (hit) return hit; const same = new Uint16Array(p.n), seen = new Map<string, number>(), N: Set<number>[] = [];
  for (let v = 0; v < p.n; v++) { const k = `${Math.round(p.pos[v * 3] * 5e3)},${Math.round(p.pos[v * 3 + 1] * 5e3)},${Math.round(p.pos[v * 3 + 2] * 5e3)}`; const q = seen.get(k); if (q === undefined) seen.set(k, v); same[v] = q ?? v; N.push(new Set()); }
  const l = p.lods[0]; for (let t = 0; t < l.length; t += 3) for (let k = 0; k < 3; k++) { const a = same[l[t + k]], b = same[l[t + (k + 1) % 3]]; if (a !== b) { N[a].add(b); N[b].add(a); } }
  const at = new Uint32Array(p.n + 1); N.forEach((s, v) => { at[v + 1] = at[v] + s.size; }); const to = new Uint16Array(at[p.n]); N.forEach((s, v) => { let i = at[v]; for (const q of s) to[i++] = q; }); const o = { same, at, to }; webs.set(p, o); return o;
}
/** Cloth does not take every bump of the body under it: even out how far each point has moved. */
function ironed(p: Part, d: Float32Array, rounds: number) {
  const { same, at, to } = web(p), q = d.slice(); for (let it = 0; it < rounds; it++) { for (let v = 0; v < p.n; v++) { const n = at[v + 1] - at[v]; if (same[v] !== v || !n) continue; for (let k = 0; k < 3; k++) { let s = 0; for (let i = at[v]; i < at[v + 1]; i++) s += d[to[i] * 3 + k]; q[v * 3 + k] = 0.4 * d[v * 3 + k] + 0.6 * s / n; } } d.set(q); }
  for (let v = 0; v < p.n; v++) if (same[v] !== v) for (let k = 0; k < 3; k++) d[v * 3 + k] = d[same[v] * 3 + k];
}
/** Move a part from the reference body on to this one. snug keeps it at least as far off the skin as it was (up to that many metres). */
export function carry(p: Part, m: Person, out: Float32Array, o: number, snug: number, fx?: Uint16Array, press?: (y: number, z: number) => number /* how firmly a hat holds hair down there */, gone?: Uint8Array /* set where hair lies wholly under it */) {
  const H = hold(p), { D } = m;
  for (let v = 0; v < p.n; v++) {
    let x = p.pos[v * 3], y = p.pos[v * 3 + 1], z = p.pos[v * 3 + 2]; for (let e = 0; e < K; e++) { const w = H.w[v * K + e], q = H.at[v * K + e] * 3; x += D[q] * w; y += D[q + 1] * w; z += D[q + 2] * w; }
    if (snug) { const q = H.at[v * K] * 3, d = (x - m.pos[q]) * m.nor[q] + (y - m.pos[q + 1]) * m.nor[q + 1] + (z - m.pos[q + 2]) * m.nor[q + 2], want = Math.min(H.d[v], snug); if (d < want) { x += m.nor[q] * (want - d); y += m.nor[q + 1] * (want - d); z += m.nor[q + 2] * (want - d); } }
    if (press) { const w = press(p.pos[v * 3 + 1], p.pos[v * 3 + 2]), q = H.at[v * K] * 3, d = (x - m.pos[q]) * m.nor[q] + (y - m.pos[q + 1]) * m.nor[q + 1] + (z - m.pos[q + 2]) * m.nor[q + 2], over = (d - 0.0015 - 0.05 * Math.min(0.05, d)) * w; if (over > 0) { x -= m.nor[q] * over; y -= m.nor[q + 1] * over; z -= m.nor[q + 2] * over; } if (gone && H.d[v] < 0.022 && press(p.pos[v * 3 + 1] + 0.012, p.pos[v * 3 + 2]) >= 1 && press(p.pos[v * 3 + 1] - 0.012, p.pos[v * 3 + 2]) >= 1) gone[v] = 1; }
    out[(o + v) * 3] = x; out[(o + v) * 3 + 1] = y; out[(o + v) * 3 + 2] = z; if (fx) fx[(o + v) * 2] = slots().of[H.at[v * K]];
  }
  if (/^(top|bottom|sock)-/.test(p.name)) { const d = new Float32Array(p.n * 3); for (let i = 0; i < d.length; i++) d[i] = out[o * 3 + i] - p.pos[i]; ironed(p, d, 14); for (let i = 0; i < d.length; i++) out[o * 3 + i] = p.pos[i] + d[i]; }
}

/* ------------------------------------------------ expressions: one small texture for everybody */
const WIDE = 1024; let table: { of: Uint16Array; tex: THREE.DataTexture; rows: number } | null = null, tableOf: Human | null = null;
/** of: per body vertex, its place in the texture (0: never moves). Each expression has rows of moves, then rows of normal changes. */
export function slots() {
  const h = getHuman(); if (table && tableOf === h) return table; near(h); const of = new Uint16Array(h.n); let n = 1; const ms = h.expr.map(e => h.morph('x-' + e)!); for (const m of ms) for (const v of m.at) if (!of[v]) of[v] = n++;
  const rows = Math.ceil(n / WIDE), a = new Uint16Array(WIDE * rows * NX * 2 * 4), half = THREE.DataUtils.toHalfFloat;
  ms.forEach((m, e) => { const p = h.pos.slice(); for (let i = 0; i < m.at.length; i++) for (let k = 0; k < 3; k++) p[m.at[i] * 3 + k] += m.d[i * 3 + k]; const N = normals(h, p), at = (block: number, s: number) => (block * rows * WIDE + s) * 4;
    for (let i = 0; i < m.at.length; i++) { const o = at(e * 2, of[m.at[i]]); for (let k = 0; k < 3; k++) a[o + k] = half(m.d[i * 3 + k] * 100); } for (let v = 0; v < h.eyes; v++) if (of[v]) { const o = at(e * 2 + 1, of[v]); for (let k = 0; k < 3; k++) a[o + k] = half(N[v * 3 + k] - refNor![v * 3 + k]); } });
  const tex = new THREE.DataTexture(a, WIDE, rows * NX * 2, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; tableOf = h; return table = { of, tex, rows };
}
void BONES;
