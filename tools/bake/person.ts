// The human being: base mesh, morph targets and weights from tools/bake/base/human.bin.gz (CC0, see CREDITS.md), turned into our people.
// Vertices stay in the pose they were modelled in (arms about 50 degrees down, elbows a little bent), because that is where they look best.
// The game's skeleton has its own rest pose; frame() works out, for every bone, the rigid move from one to the other.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { B, BONES, NB } from '../../client/chars/rig.ts';
export type P3 = [number, number, number];

const raw = zlib.gunzipSync(fs.readFileSync(path.resolve(process.cwd(), 'tools/bake/base/human.bin.gz'))), hl = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + hl).toString());
const blob = (k: string) => { const [o, l] = head.index[k], s = 4 + hl + o; return raw.buffer.slice(raw.byteOffset + s, raw.byteOffset + s + l) as ArrayBuffer; };
export const N: number = head.n, BODY_N = 13380;
export const UV = new Uint16Array(blob('uv')), FACES = new Uint16Array(blob('faces')), PARTS: Record<string, [number, number][]> = head.parts, MARK: Record<string, number> = head.joints;
const BASE = new Int16Array(blob('xyz')), T = new Uint8Array(blob('targets')), U = 1e-4; // source units are 0.1 m in thousandths
export const targetNames = Object.keys(head.targets);
const cache = new Map<string, { v: Uint32Array; d: Float32Array }>();
function target(name: string) {
  const hit = cache.get(name); if (hit) return hit; const e = head.targets[name]; if (!e) throw new Error('no target ' + name); let [at, n] = e as [number, number];
  const num = () => { let r = 0, s = 0, b; do { b = T[at++]; r |= (b & 127) << s; s += 7; } while (b & 128); return r & 1 ? -(r + 1) / 2 : r / 2; };
  const v = new Uint32Array(n), d = new Float32Array(n * 3); let last = 0; for (let i = 0; i < n; i++) v[i] = last += num(); for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) d[i * 3 + k] = num() * U; const o = { v, d }; cache.set(name, o); return o;
}
/** target name -> weight. 'l+r/...' style pairs are spelled '*-eye-...' and applied to both sides. */
export type Recipe = Record<string, number>;
export function apply(out: Float32Array, r: Recipe) {
  for (const k in r) { const w = r[k]; if (!w) continue; const both = k.includes('*') ? [k.replace('*', 'l'), k.replace('*', 'r')] : [k]; for (const n of both) { const t = target(n); for (let i = 0; i < t.v.length; i++) { const o = t.v[i] * 3; out[o] += t.d[i * 3] * w; out[o + 1] += t.d[i * 3 + 1] * w; out[o + 2] += t.d[i * 3 + 2] * w; } } } return out;
}
export const mesh = (r: Recipe) => { const p = new Float32Array(N * 3); for (let i = 0; i < p.length; i++) p[i] = BASE[i] * U; return apply(p, r); };
/** Signed control: a name with a decr/incr (or down/up, in/out ...) pair at the end. */
const PAIR: [string, string][] = [['decr', 'incr'], ['down', 'up'], ['in', 'out'], ['backward', 'forward'], ['concave', 'convex'], ['compress', 'uncompress']], known = new Set(targetNames);
export function dials(o: Record<string, number>): Recipe {
  const r: Recipe = {}; for (const k in o) { const probe = k.replace('*', 'l'); if (known.has(probe)) { r[k] = (r[k] ?? 0) + o[k]; continue; } const p = PAIR.find(([a, b]) => known.has(`${probe}-${a}`) && known.has(`${probe}-${b}`)); if (!p) throw new Error('no dial ' + k); r[`${k}-${o[k] < 0 ? p[0] : p[1]}`] = Math.abs(o[k]); } return r;
}
export const sum = (...a: Recipe[]) => { const o: Recipe = {}; for (const r of a) for (const k in r) o[k] = (o[k] ?? 0) + r[k]; return o; };
export type Sex = 'm' | 'f';
/** The big sliders. muscle 0 average .. 1 most; weight -1..1; height -1..1; ideal 0..1; race sums to 1; old 0..1. */
export function macro(sex: Sex, o: { muscle: number; weight: number; height?: number; ideal?: number; race?: P3; old?: number; cup?: number }): Recipe {
  const s = sex === 'm' ? 'male' : 'female', r: Recipe = {}, add = (k: string, w: number) => { if (w) r[k] = (r[k] ?? 0) + w; }, m = [['averagemuscle', 1 - o.muscle], ['maxmuscle', o.muscle]] as const, W = [['averageweight', 1 - Math.abs(o.weight)], [o.weight < 0 ? 'minweight' : 'maxweight', Math.abs(o.weight)]] as const, old = o.old ?? 0;
  for (const [a, x] of m) { for (const [b, y] of W) add(`universal-${s}-young-${a}-${b}`, x * y * (1 - old)); if (o.height) add(`height/${s}-young-${a}-averageweight-${o.height < 0 ? 'min' : 'max'}height`, x * Math.abs(o.height)); add(`proportions/${s}-young-${a}-averageweight-idealproportions`, x * (o.ideal ?? 0)); if (sex === 'f') add(`breast/female-young-${a}-averageweight-mincup-averagefirmness`, x * (o.cup ?? 0.6)); }
  if (old) add(`universal-${s}-old-averagemuscle-averageweight`, old); const race = o.race ?? [0.34, 0.33, 0.33]; ['african', 'asian', 'caucasian'].forEach((n, i) => add(`${n}-${s}-young`, race[i] * (n === 'caucasian' ? 1 - old : 1))); if (old) add(`caucasian-${s}-old`, race[2] * old); return r;
}

/* ------------------------------------------------ joints and frames */
type Vec = P3; const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mark = (p: Float32Array, name: string): P3 => { const f = MARK[name], o: P3 = [0, 0, 0]; if (f === undefined) throw new Error('no marker ' + name); for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) o[k] += p[(f + i) * 3 + k] / 8; return o; };
const mean = (...a: P3[]): P3 => [0, 1, 2].map(k => a.reduce((s, q) => s + q[k], 0) / a.length) as P3, mid = (a: P3, b: P3, t: number): P3 => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t) as P3;
export const eyeCentre = (p: Float32Array, side: 0 | 1): P3 => { const f = 14598 + side * 72, o: P3 = [0, 0, 0], lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = f; i < f + 72; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[i * 3 + k]); hi[k] = Math.max(hi[k], p[i * 3 + k]); } for (let k = 0; k < 2; k++) o[k] = (lo[k] + hi[k]) / 2; o[2] = lo[2] + (hi[0] - lo[0]) / 2; return o; };
export const eyeRadius = (p: Float32Array) => { let lo = 9, hi = -9; for (let i = 14598; i < 14670; i++) { lo = Math.min(lo, p[i * 3]); hi = Math.max(hi, p[i * 3]); } return (hi - lo) / 2; };

type M3 = [Vec, Vec, Vec]; // columns
const frameOf = (dir: Vec, pole: Vec): M3 => { const a = unit(dir), c = unit(cross(a, pole)), b = cross(c, a); return [a, b, c]; };
/** Rotation taking frame a to frame b. */
const turn = (a: M3, b: M3): number[] => { const m = Array(9).fill(0); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) m[r * 3 + c] += b[k][r] * a[k][c]; return m; };
const mul = (m: number[], v: Vec): Vec => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const EYE3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], H = Math.SQRT1_2;
/** native: joint where it was modelled. rest: the same joint in the game's rest pose. R: rotation between them, row major. */
export interface Frame { native: P3[]; rest: P3[]; R: number[][] }
export function frame(p: Float32Array): Frame {
  const m = (n: string) => mark(p, n), native: Record<string, P3> = {}, R: Record<string, number[]> = {};
  native.hips = mid(m('pelvis'), mean(m('l-upper-leg'), m('r-upper-leg')), 0.3); native.spine = m('spine-4'); native.chest = mid(m('spine-3'), m('spine-2'), 0.45); native.neck = m('neck'); native.head = m('head');
  for (const [S, s, x] of [['L', 'l', 1], ['R', 'r', -1]] as const) {
    const j = (n: string) => m(`${s}-${n}`), sh = j('shoulder'), el = j('elbow'), wr = j('hand'), hip = j('upper-leg'), kn = j('knee'), an = j('ankle'), ball = j('foot-1');
    native['clav' + S] = j('clavicle'); native['uarm' + S] = sh; native['farm' + S] = el; native['hand' + S] = wr;
    native['idx1' + S] = j('finger-2-1'); native['idx2' + S] = j('finger-2-2'); native['fin1' + S] = mean(j('finger-3-1'), j('finger-4-1')); native['fin2' + S] = mean(j('finger-3-2'), j('finger-4-2')); native['thumb' + S] = mid(j('finger-1-1'), j('finger-1-2'), 0.35);
    native['thigh' + S] = hip; native['shin' + S] = kn; native['foot' + S] = an; native['toe' + S] = mean(j('toe-2-1'), j('toe-3-1'), ball); native['toe' + S][0] = mean(j('toe-2-1'), j('toe-3-1'))[0];
    // Arms: straightened along one line 45 degrees down, elbow hinge across the body's front, thumb forward.
    const u = unit(sub(el, sh)), f = unit(sub(wr, el)), down: Vec = [H * x, -H, 0], hinge: Vec = unit(cross(u, f)), restHinge: Vec = unit(cross(down, [0, 0, 1]));
    R['uarm' + S] = turn([u, cross(hinge, u), hinge], [down, cross(restHinge, down), restHinge]); R['farm' + S] = turn([f, cross(hinge, f), hinge], [down, cross(restHinge, down), restHinge]);
    const across = unit(sub(j('finger-2-1'), j('finger-5-1'))), kdir = unit(sub(mean(j('finger-3-1'), j('finger-4-1')), wr)); R['hand' + S] = turn(frameOf(kdir, across), frameOf(down, [0, 0, 1]));
    // Legs: straight down, kneecap and toes to the front.
    const thighD: Vec = unit([0.03 * x, -1, 0.02]), shinD: Vec = unit([0.022 * x, -1, -0.07]); R['thigh' + S] = turn(frameOf(sub(kn, hip), [0, 0, 1]), frameOf(thighD, [0, 0, 1])); R['shin' + S] = turn(frameOf(sub(an, kn), [0, 0, 1]), frameOf(shinD, [0, 0, 1])); R['foot' + S] = EYE3; R['toe' + S] = EYE3;
    native['ftw' + S] = mid(el, wr, 0.62); R['ftw' + S] = half(R['farm' + S], R['hand' + S]);
    native['dlt' + S] = sh; R['dlt' + S] = half(EYE3, R['uarm' + S]); native['elb' + S] = el; R['elb' + S] = half(R['uarm' + S], R['farm' + S]);
    native['grn' + S] = hip; R['grn' + S] = half(EYE3, R['thigh' + S]); native['kne' + S] = kn; R['kne' + S] = half(R['thigh' + S], R['shin' + S]);
  }
  // Walk the tree: a joint rests where its parent's frame carries it.
  const nat: P3[] = [], rest: P3[] = [], rot: number[][] = []; const eyes = [eyeCentre(p, 0), eyeCentre(p, 1)];
  const extra: Record<string, P3> = { jaw: m('jaw'), hairB1: [0, eyes[0][1] + 0.0, native.head[2] - 0.095], hairB2: [0, eyes[0][1] - 0.12, native.head[2] - 0.1], hairB3: [0, eyes[0][1] - 0.24, native.head[2] - 0.1], hairL: [0.08, eyes[0][1], native.head[2]], hairR: [-0.08, eyes[0][1], native.head[2]], hairT: [0, eyes[0][1] + 0.12, native.head[2]], strL: mid(native.neck, native.clavL, 0.5), strR: mid(native.neck, native.clavR, 0.5), tailL: [0.08, native.hips[1] + 0.05, native.hips[2] - 0.13], tailR: [-0.08, native.hips[1] + 0.05, native.hips[2] - 0.13], hem: [0, native.hips[1] + 0.07, native.hips[2]], pend: [0, native.clavL[1] - 0.02, native.clavL[2] + 0.03] };
  BONES.forEach((b, i) => {
    const at = native[b.name] ?? extra[b.name] ?? (/^(eye|lid)/.test(b.name) ? eyes[b.name.endsWith('L') ? 0 : 1] : /^brow|^mouth|^lip/.test(b.name) ? m('mouth') : null), q = b.parent; if (!at) throw new Error('no joint for ' + b.name); nat[i] = at; const r = R[b.name] ?? (q >= 0 ? rot[q] : EYE3); rot[i] = r; if (q < 0) { rest[i] = [...at]; return; } const d = mul(rot[q], sub(at, nat[q])); rest[i] = [rest[q][0] + d[0], rest[q][1] + d[1], rest[q][2] + d[2]];
  });
  return { native: nat, rest, R: rot };
}
/** Halfway rotation between two (row major), by averaging and squaring up again. */
function half(a: number[], b: number[]): number[] { const s = a.map((v, i) => v + b[i]), c = (k: number): Vec => [s[k], s[k + 3], s[k + 6]], x = unit(c(0)), y0 = c(1), y = unit([y0[0] - x[0] * dot(x, y0), y0[1] - x[1] * dot(x, y0), y0[2] - x[2] * dot(x, y0)]), z = cross(x, y); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; }

/* ------------------------------------------------ weights */
const MAP = (n: string): [string, number][] => {
  const S = n.endsWith('.L') ? 'L' : 'R', b = n.replace(/\.[LR]$/, '');
  if (/^(root|pelvis)/.test(b)) return [['hips', 1]]; if (b === 'spine05') return [['hips', 0.6], ['spine', 0.4]]; if (b === 'spine04') return [['spine', 0.85], ['hips', 0.15]]; if (b === 'spine03') return [['spine', 0.45], ['chest', 0.55]]; if (/^spine0[12]|breast/.test(b)) return [['chest', 1]];
  if (b === 'neck01') return [['neck', 0.6], ['chest', 0.4]]; if (b === 'neck02') return [['neck', 0.9], ['head', 0.1]]; if (b === 'neck03') return [['neck', 0.45], ['head', 0.55]];
  if (b === 'clavicle') return [['clav' + S, 0.8], ['chest', 0.2]]; if (b === 'shoulder01') return [['clav' + S, 0.35], ['dlt' + S, 0.65]]; if (/^upperarm/.test(b)) return [['uarm' + S, 1]]; if (b === 'lowerarm01') return [['farm' + S, 1]]; if (b === 'lowerarm02') return [['ftw' + S, 1]]; if (/^(wrist|metacarpal)/.test(b)) return [['hand' + S, 1]];
  if (/^finger1/.test(b)) return b === 'finger1-1' ? [['thumb' + S, 0.75], ['hand' + S, 0.25]] : [['thumb' + S, 1]]; if (/^finger2/.test(b)) return [[(b.endsWith('1') ? 'idx1' : 'idx2') + S, 1]]; if (/^finger/.test(b)) return [[(b.endsWith('1') ? 'fin1' : 'fin2') + S, 1]];
  if (/^upperleg/.test(b)) return [['thigh' + S, 1]]; if (/^lowerleg/.test(b)) return [['shin' + S, 1]]; if (b === 'foot') return [['foot' + S, 1]]; if (/^toe/.test(b)) return [['toe' + S, 1]]; return [['head', 1]];
};
/** Where a joint folds, a share of the blend goes to a bone turned half way: that is what keeps knees, hips, elbows and shoulders from caving in. */
const HALF: [string, string, string][] = ['L', 'R'].flatMap(s => [['chest', 'uarm' + s, 'dlt' + s], ['clav' + s, 'uarm' + s, 'dlt' + s], ['uarm' + s, 'farm' + s, 'elb' + s], ['hips', 'thigh' + s, 'grn' + s], ['thigh' + s, 'shin' + s, 'kne' + s]] as [string, string, string][]);
export const WEIGHTS: Map<number, number>[] = (() => {
  const count = new Uint8Array(blob('wcount')), bone = new Uint8Array(blob('wbone')), val = new Uint16Array(blob('wval')), maps = (head.bones as string[]).map(MAP), out: Map<number, number>[] = []; let o = 0;
  for (let v = 0; v < N; v++) {
    const w = new Map<number, number>(), add = (b: number, x: number) => { w.set(b, (w.get(b) ?? 0) + x); }; for (let k = 0; k < count[v]; k++, o++) for (const [b, s] of maps[bone[o]]) add(B[b], (val[o] / 1000) * s);
    if (!w.size) add(B.head, 1); let sumW = 0; for (const x of w.values()) sumW += x; for (const [b, x] of w) w.set(b, x / sumW);
    for (const [a, c, h] of HALF) { const x = w.get(B[a]) ?? 0, y = w.get(B[c]) ?? 0, q = Math.min(x, y) * 0.9; if (q > 0.01) { w.set(B[a], x - q); w.set(B[c], y - q); add(B[h], q * 2); } }
    out.push(w);
  } return out;
})();
/** Blend of weights at several vertices, cut to the four that matter, as bytes. */
export function skinBytes(list: [Map<number, number>, number][], bi: Uint8Array, bw: Uint8Array, at: number) {
  const m = new Map<number, number>(); for (const [w, k] of list) for (const [b, x] of w) m.set(b, (m.get(b) ?? 0) + x * k); const s = [...m].filter(q => q[1] > 0.006).sort((a, b) => b[1] - a[1]).slice(0, 4), tot = s.reduce((a, q) => a + q[1], 0) || 1; let left = 255; s.forEach(([b, x], i) => { const v = i === s.length - 1 ? left : Math.round((x / tot) * 255); bi[at * 4 + i] = b; bw[at * 4 + i] = v; left -= v; });
}
void NB;
