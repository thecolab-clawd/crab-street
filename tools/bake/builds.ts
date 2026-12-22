// Who our people are, as numbers: ten builds and the library of faces. Weights go to morph targets; see person.ts for what the dials mean.
import { BODY_N, N, WEIGHTS, apply, dials, macro, mark, mesh, sum, type P3, type Recipe, type Sex } from './person.ts';
import { B } from '../../client/chars/rig.ts';
export type Build = 'slim' | 'athletic' | 'stocky' | 'tall' | 'curvy';
export const BUILDS: Build[] = ['slim', 'athletic', 'stocky', 'tall', 'curvy'];
interface BuildDef { r: Recipe; tall: number; heads: number }
const legs = (thigh: number, calf: number, glute = 0.3) => ({ '*-upperleg-muscle': thigh, '*-lowerleg-muscle': calf, 'buttocks/buttocks-volume': glute });
const L = (o: Record<string, number>) => dials(Object.fromEntries(Object.entries(o).map(([k, v]) => [k.includes('/') ? k : `${/^(torso)/.test(k) ? 'torso' : /^hip/.test(k) ? 'hip' : /^measure/.test(k) ? 'measure' : /^neck/.test(k) ? 'neck' : 'armslegs'}/${k}`, v])));
/** The game's names; what they stand for: slim = lean winger, athletic = all-rounder, stocky = powerful defender, tall = striker, curvy = compact playmaker. */
export const BODIES: Record<Sex, Record<Build, BuildDef>> = {
  m: {
    slim: { tall: 1.77, heads: 7.45, r: sum(macro('m', { muscle: 0.45, weight: -0.45, height: 0.1, ideal: 0.6 }), L({ ...legs(0.35, 0.3), '*-upperarm-muscle': 0.1, 'torso-scale-horiz': -0.1 })) },
    athletic: { tall: 1.8, heads: 7.4, r: sum(macro('m', { muscle: 0.7, weight: -0.2, height: 0.12, ideal: 0.7 }), L({ ...legs(0.45, 0.4), '*-upperarm-muscle': 0.15, 'torso-vshape': 0.15 })) },
    stocky: { tall: 1.85, heads: 7.45, r: sum(macro('m', { muscle: 0.95, weight: 0.12, height: 0.15, ideal: 0.6 }), L({ ...legs(0.5, 0.45), '*-upperarm-muscle': 0.35, '*-upperarm-shoulder-muscle': 0.3, 'torso-muscle-pectoral': 0.25, 'torso-muscle-dorsi': 0.3, 'neck-scale-horiz': 0.35, 'torso-scale-horiz': 0.15 })) },
    tall: { tall: 1.91, heads: 7.65, r: sum(macro('m', { muscle: 0.65, weight: -0.25, height: 0.4, ideal: 0.6 }), L({ ...legs(0.35, 0.35), 'torso-vshape': 0.2, '*-upperarm-shoulder-muscle': 0.15 })) },
    curvy: { tall: 1.71, heads: 7.25, r: sum(macro('m', { muscle: 0.8, weight: -0.02, height: -0.12, ideal: 0.5 }), L({ ...legs(0.6, 0.55, 0.4), '*-upperarm-muscle': 0.2 })) },
  },
  f: {
    slim: { tall: 1.68, heads: 7.45, r: sum(macro('f', { muscle: 0.55, weight: -0.4, height: 0.05, ideal: 0.5, cup: 0.9 }), L({ ...legs(0.35, 0.3) })) },
    athletic: { tall: 1.71, heads: 7.4, r: sum(macro('f', { muscle: 0.75, weight: -0.15, height: 0.05, ideal: 0.5, cup: 0.8 }), L({ ...legs(0.45, 0.4), '*-upperarm-muscle': 0.15 })) },
    stocky: { tall: 1.76, heads: 7.45, r: sum(macro('f', { muscle: 1, weight: 0.1, height: 0.1, ideal: 0.4, cup: 0.7 }), L({ ...legs(0.5, 0.45), '*-upperarm-muscle': 0.3, '*-upperarm-shoulder-muscle': 0.25, 'neck-scale-horiz': 0.2, 'torso-scale-horiz': 0.12 })) },
    tall: { tall: 1.81, heads: 7.65, r: sum(macro('f', { muscle: 0.7, weight: -0.2, height: 0.35, ideal: 0.5, cup: 0.9 }), L({ ...legs(0.35, 0.35), 'torso-vshape': 0.1 })) },
    curvy: { tall: 1.63, heads: 7.2, r: sum(macro('f', { muscle: 0.8, weight: 0.02, height: -0.1, ideal: 0.4, cup: 0.7 }), L({ ...legs(0.55, 0.5, 0.45), '*-upperarm-muscle': 0.15 })) },
  },
};
/** 1 on the head, easing to 0 down the neck. */
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const HEADNESS = (() => { const o = new Float32Array(N); for (let v = 0; v < N; v++) { const w = WEIGHTS[v]; o[v] = v >= BODY_N ? 1 : smooth((w.get(B.head) ?? 0) + (w.get(B.neck) ?? 0) * 0.45); } return o; })();
/** Soles, crown and the point of the chin. */
const CHIN = 780, tops = (p: Float32Array): [number, number, number] => { let lo = 9, hi = -9; for (let i = 0; i < BODY_N; i++) { lo = Math.min(lo, p[i * 3 + 1]); hi = Math.max(hi, p[i * 3 + 1]); } return [lo, hi, p[CHIN * 3 + 1]]; };
export interface Body { p: Float32Array; /** how much bigger than the source this head is */ k: number; size: number; heads: number }
const made = new Map<string, Body>();
export function body(sex: Sex, b: Build): Body {
  const hit = made.get(sex + b); if (hit) return hit; const d = BODIES[sex][b], p = mesh(d.r), marks = N; let [lo, hi, chin] = tops(p); const s = d.tall / (hi - lo);
  for (let i = 0; i < marks; i++) { p[i * 3] *= s; p[i * 3 + 1] = (p[i * 3 + 1] - lo) * s; p[i * 3 + 2] *= s; }
  // Heads are matched to the build, growing from the base of the skull so the neck goes along.
  let k = 1; for (let n = 0; n < 4; n++) { [lo, hi, chin] = tops(p); const q = Math.pow((hi - lo) / (hi - chin) / d.heads, 1.05); k *= q; const o = mark(p, 'neck'), h = mark(p, 'head'), c: P3 = [0, o[1] * 0.65 + h[1] * 0.35, h[2] - 0.02]; for (let i = 0; i < N; i++) { const f = 1 + (q - 1) * headOf(i, p, o, h); for (let a = 0; a < 3; a++) p[i * 3 + a] = c[a] + (p[i * 3 + a] - c[a]) * f; } }
  [lo, hi, chin] = tops(p); const out = { p, k: k * s, size: hi - lo, heads: (hi - lo) / (hi - chin) }; made.set(sex + b, out); return out;
}
/** Joint markers carry no weights of their own: those above the neck go with the head. */
const headOf = (i: number, p: Float32Array, neck: P3, hd: P3) => (i < BODY_N || i > 14597 ? HEADNESS[i] : i >= 13606 ? smooth((p[i * 3 + 1] - neck[1]) / (hd[1] - neck[1])) : 1);

/* ------------------------------------------------ faces */
const F = (o: Record<string, number>) => dials(Object.fromEntries(Object.entries(o).map(([k, v]) => { const q = k.replace(/^[*lr]-/, ''), d = q.startsWith('head') ? 'head' : q.startsWith('forehead') ? 'forehead' : q.startsWith('eyebrows') ? 'eyebrows' : q.startsWith('eye') ? 'eyes' : q.startsWith('nose') ? 'nose' : q.startsWith('mouth') ? 'mouth' : q.startsWith('ear') ? 'ears' : q.startsWith('chin') ? 'chin' : q.startsWith('cheek') ? 'cheek' : 'asym'; return [k.includes('/') ? k : `${d}/${k}`, v]; })));
/** One face: ancestry mix, then features. The same recipe is worked out on a man's and on a woman's head. */
export interface FaceDef { name: string; race: P3; old?: number; f: Recipe }
const f = (name: string, race: P3, o: Record<string, number>): FaceDef => ({ name, race, f: F(o) });
/** race: African, Asian, European shares. Every face gets a little of its own lopsidedness. The first eight keep the numbers old saves use. */
export const FACES_LIB: FaceDef[] = [
  f('Oval', [0.15, 0.2, 0.65], { 'head-oval': 0.35, 'asym/asym-jaw-1-l': 0.25, 'asym/asym-brown-1-r': 0.2 }),
  f('Square', [0.05, 0.1, 0.85], { 'head-square': 0.35, 'chin-width': 0.15, 'chin-bones': 0.35, '*-cheek-bones': 0.25, 'nose-hump': 0.15, 'asym/asym-nose-1-l': 0.25, 'asym/asym-mouth-1-r': 0.2 }),
  f('Round', [0.3, 0.45, 0.25], { 'head-round': 0.3, '*-cheek-volume': 0.2, 'nose-scale-horiz': 0.15, 'mouth-lowerlip-volume': 0.2, 'asym/asym-brown-2-l': 0.25 }),
  f('Long', [0.1, 0.05, 0.85], { 'head-rectangular': 0.35, 'head-scale-vert': 0.2, 'nose-scale-vert': 0.25, 'chin-height': 0.15, '*-cheek-volume': -0.25, 'asym/asym-jaw-2-r': 0.2 }),
  f('Heart', [0.05, 0.75, 0.2], { 'head-invertedtriangular': 0.35, '*-cheek-bones': 0.25, 'chin-width': -0.15, 'asym/asym-eye-1-l': 0.2 }),
  f('Heavy Jaw', [0.35, 0.1, 0.55], { 'head-square': 0.3, 'chin-bones': 0.5, 'chin-width': 0.3, 'chin-prominent': 0.25, 'forehead-trans': 0.15, 'nose-width2': 0.25, 'asym/asym-nose-2-r': 0.25 }),
  f('Diamond', [0.7, 0.05, 0.25], { 'head-diamond': 0.35, '*-cheek-bones': 0.45, '*-cheek-volume': -0.2, 'chin-prominent': 0.1, 'asym/asym-cheek-1-l': 0.2 }),
  f('Weathered', [0.05, 0.05, 0.9], { 'head-rectangular': 0.25, '*-cheek-volume': -0.35, 'nose-scale-depth': 0.25, 'nose-hump': 0.3, '*-ear-scale': 0.35, 'mouth-laugh-lines': 0.3, 'asym/asym-ear-1-l': 0.4 }),
  f('Lean', [0.95, 0, 0.05], { 'head-oval': 0.3, '*-cheek-bones': 0.3, '*-cheek-volume': -0.15, 'chin-prominent': 0.15, 'nose-scale-horiz': -0.1, 'asym/asym-jaw-1-r': 0.2 }),
  f('Broad', [0.45, 0.35, 0.2], { 'head-square': 0.25, 'head-fat': 0.15, 'chin-bones': 0.3, 'nose-scale-horiz': 0.3, 'mouth-scale-horiz': 0.15, 'neck/neck-scale-horiz': 0.2, 'asym/asym-mouth-2-l': 0.2 }),
  f('Chiselled', [0, 0.15, 0.85], { 'head-rectangular': 0.2, '*-cheek-bones': 0.5, '*-cheek-volume': -0.3, 'chin-bones': 0.35, 'chin-prominent': 0.2, 'chin-cleft': 0.4, 'asym/asym-brown-1-l': 0.25 }),
  f('Soft', [0.2, 0.3, 0.5], { 'head-oval': 0.45, '*-cheek-volume': 0.15, 'chin-width': -0.1, 'mouth-lowerlip-volume': 0.25, 'nose-point': 0.15, 'asym/asym-eye-3-r': 0.2 }),
  f('High Cheek', [0.15, 0.8, 0.05], { 'head-diamond': 0.25, '*-cheek-bones': 0.45, '*-cheek-trans': 0.2, 'chin-width': 0.05, 'asym/asym-jaw-3-l': 0.2 }),
  f('Sharp', [0.6, 0.05, 0.35], { 'head-triangular': 0.1, 'head-oval': 0.2, '*-cheek-bones': 0.35, 'chin-triangle': 0.2, 'nose-scale-depth': 0.15, 'nose-width1': -0.2, 'asym/asym-nose-3-l': 0.2 }),
  f('Rugged', [0.1, 0.25, 0.65], { 'head-square': 0.25, 'forehead-nubian': 0.15, 'chin-bones': 0.3, 'nose-hump': 0.35, 'nose-width1': 0.2, '*-cheek-inner': 0.1, 'asym/asym-nose-4-r': 0.4, 'asym/asym-mouth-1-l': 0.2 }),
  f('Narrow', [0.05, 0.35, 0.6], { 'head-scale-horiz': -0.25, 'head-rectangular': 0.2, 'nose-scale-vert': 0.1, 'chin-prominent': 0.15, 'asym/asym-brown-2-r': 0.2 }),
];
/** Features picked on top of a face, in the terms of the editor. */
export const PICKS: Record<string, Record<string, Recipe>> = {
  nose: { straight: {}, button: F({ 'nose-scale-vert': -0.25, 'nose-point': 0.35, 'nose-curve': -0.25, 'nose-volume': -0.1 }), broad: F({ 'nose-scale-horiz': 0.35, 'nose-width3': 0.35, 'nose-flaring': 0.25, 'nose-point-width': 0.25 }), long: F({ 'nose-scale-vert': 0.4, 'nose-scale-depth': 0.2, 'nose-width2': -0.15 }), hooked: F({ 'nose-hump': 0.6, 'nose-curve': 0.35, 'nose-point': -0.25, 'nose-scale-depth': 0.25 }), snub: F({ 'nose-point': 0.6, 'nose-base': 0.25, 'nose-scale-depth': -0.1 }), broken: F({ 'nose-hump': 0.45, 'nose-width1': 0.35, 'nose-width2': 0.3, 'asym/asym-nose-1-r': 0.8, 'asym/asym-nose-4-l': 0.5 }) },
  mouth: { neutral: {}, full: F({ 'mouth-upperlip-volume': 0.4, 'mouth-lowerlip-volume': 0.45, 'mouth-upperlip-height': 0.3, 'mouth-lowerlip-height': 0.3 }), thin: F({ 'mouth-upperlip-height': -0.35, 'mouth-lowerlip-height': -0.3, 'mouth-upperlip-volume': -0.25, 'mouth-lowerlip-volume': -0.25 }), wide: F({ 'mouth-scale-horiz': 0.4 }), smirk: F({ 'mouth-angles': 0.25, 'asym/asym-mouth-1-l': 0.5 }), pout: F({ 'mouth-scale-horiz': -0.25, 'mouth-lowerlip-volume': 0.45, 'mouth-upperlip-volume': 0.3, 'mouth-cupidsbow': 0.3 }) },
  eyes: { almond: F({ '*-eye-corner2': 0.15 }), round: F({ '*-eye-height2': 0.3, '*-eye-scale': 0.1 }), hooded: F({ '*-eye-eyefold': -0.45, '*-eye-eyefold-angle': -0.3, '*-eye-height2': -0.15 }), sharp: F({ '*-eye-corner2': 0.45, '*-eye-height2': -0.1 }), sleepy: F({ '*-eye-corner2': -0.3, '*-eye-height2': -0.3, '*-eye-eyefold': -0.15 }), wide: F({ '*-eye-height2': 0.45, '*-eye-scale': 0.15 }), mono: F({ '*-eye-epicanthus': -0.5, '*-eye-eyefold': -0.3, '*-eye-height2': -0.1 }) },
};
/** The far end of the age slider: about seventy. Players sit well below a half. */
export const AGE = (sex: Sex): Recipe => { const s = sex === 'm' ? 'male' : 'female'; return sum({ [`caucasian-${s}-old`]: 1, [`caucasian-${s}-young`]: -1, [`universal-${s}-old-averagemuscle-averageweight`]: 0.8, [`universal-${s}-young-averagemuscle-averageweight`]: -0.8 }, F({ 'mouth-laugh-lines': 0.4, '*-eye-bag': 0.5 })); };
const NEUTRAL = (sex: Sex) => mesh(BODIES[sex].athletic.r);
export function faceDelta(sex: Sex, d: FaceDef): Float32Array {
  const b = BODIES[sex].athletic.r, third: P3 = [0.34, 0.33, 0.33], race = sum(macro(sex, { muscle: 0, weight: 0, race: d.race })), base = macro(sex, { muscle: 0, weight: 0, race: third }), diff: Recipe = {};
  for (const k of new Set([...Object.keys(race), ...Object.keys(base)])) if (/young$/.test(k)) diff[k] = (race[k] ?? 0) - (base[k] ?? 0); void b;
  return settle(apply(new Float32Array(N * 3), sum(diff, d.f)), sex);
}
const refs: Partial<Record<Sex, Float32Array>> = {};
/** Keep a change of face on the head: no drifting off the neck, nothing below it. */
export function settle(d: Float32Array, sex: Sex) { const p = (refs[sex] ??= NEUTRAL(sex)), h = MARKER('head'), o = [0, 1, 2].map(k => { let s = 0; for (let i = 0; i < 8; i++) s += d[(h + i) * 3 + k] / 8; return s; }), nk = mark(p, 'neck'), hd = mark(p, 'head'); for (let i = 0; i < N; i++) { const w = headOf(i, p, nk, hd); for (let k = 0; k < 3; k++) d[i * 3 + k] = (d[i * 3 + k] - o[k]) * w; } return d; }
import { MARK } from './person.ts';
const MARKER = (n: string) => MARK[n];
export { F as features };
