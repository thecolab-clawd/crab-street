// Everything worn on the body and legs, cut and draped on the reference body and carried to every other build at runtime.
// A garment is one piece of cloth from edge to edge. Collars, cuffs, hems, stripes and zips are lines on that cloth, not strips laid over it:
// two layers that nearly touch cross as soon as they are simplified or the arm moves, and that is what a torn hem looks like.
import { part } from './parts.ts';
import { MAT } from '../../client/chars/rig.ts';
import { abs, clamp, cos, hypot, lerp, max, min, PI, sin, sstep, type P3 } from './sdf.ts';
import { ELBOW, armSide, armU, bustField, borrow, field, legC, legField, armhole, legwear, shirt, skintight, type Ease, type Garment, type LegCut, type ShirtCut } from './tailor.ts';
import { bit, button, cord, solids } from './garment.ts';
import { sweep, type Fn } from './sheet.ts';
import type { MeshPiece } from './mesh.ts';

type Mat = (x: number, y: number, z: number) => number;
const HIDE = { reach: 0.12, edge: 0.014, skip: [MAT.inner] }, BARE = { ...HIDE, reach: 0.034, edge: 0.03 }, CROP = { ...HIDE, edge: 0.075 };
/** Metres to the nearest seam: round the armhole, and down the side. */
const seams = (g: Garment): Fn => (x, y, z) => min(abs(x) > 0.1 ? abs(g.e.seam(x, y, z)) : 0.05, hypot(z - 0.022, max(0, y - 1.27)) + (abs(x) < 0.1 ? 0.05 : 0));
interface Style { neck?: number; cuff?: number; hem?: number; cuffMat?: number; hemMat?: number; neckMat?: number; body?: Mat; arm?: Mat; lines?: Fn[]; raise?: Fn; tris?: number; th?: number; seam?: boolean; more?: (g: Garment) => MeshPiece[]; proud?: number }
const top = (name: string, c: ShirtCut, s: Ease, o: Style) => {
  const g = shirt(c, s), e = g.e, { neck = 0, cuff = 0, hem = 0, proud = 0.0006 } = o, N: Fn = (x, y, z) => e.neck(x, y, z) - neck, C: Fn = (x, y, z) => e.sleeve(x, y, z) - cuff, H: Fn = (x, y, z) => e.hem(x, y, z) - hem, sm = seams(g), long = (c.sleeve?.end ?? 0) > ELBOW;
  part('top-' + name, () => [bit(g, {
    lines: [...(neck ? [N] : []), ...(cuff ? [C] : []), ...(hem ? [H] : []), ...(c.sleeve ? [e.seam] : []), ...(o.lines ?? [])],
    mat: (x, y, z) => (neck && N(x, y, z) < 0 ? o.neckMat ?? MAT.topRib : cuff && C(x, y, z) < 0 ? o.cuffMat ?? MAT.topRib : hem && H(x, y, z) < 0 ? o.hemMat ?? MAT.top : c.sleeve && e.seam(x, y, z) > 0 && abs(x) > 0.1 ? o.arm?.(x, y, z) ?? MAT.sleeve : o.body?.(x, y, z) ?? MAT.top),
    // A trim is folded double, so it stands a hair prouder than the cloth it finishes.
    raise: (x, y, z) => (o.raise?.(x, y, z) ?? 0) + proud * max(neck ? sstep(0.001, -0.001, N(x, y, z)) : 0, cuff ? sstep(0.001, -0.001, C(x, y, z)) : 0),
    th: o.th ?? 0.0022, inner: MAT.inner, inside: (x, y) => (abs(x) > 0.3 ? 0.045 : y > 1.38 ? 0.03 : 0.05), tint: (x, y, z) => [o.seam === false ? 1 : min(1, sm(x, y, z) / 0.031), 0], tris: o.tris ?? (long ? 6200 : 5400), lod: [0.34, 0.12], err: 0.0055, lock: (x, y, z, ed) => ed < 0.0005 && e.neck(x, y, z) < 0.012,
  }), ...(o.more?.(g) ?? [])], { ray: long ? field : bustField, hides: { ...(!c.sleeve ? BARE : c.hem > 1 ? CROP : HIDE), also: (x, y, z) => y > 1.34 && y < 1.53 && abs(x) < 0.2 && min(e.neck(x, y, z), c.sleeve ? 1 : e.sleeve(x, y, z)) > (abs(x) > 0.05 ? 0 : 0.005) /* the shoulders lie right under the cloth and would show at the collar when an arm lifts */ }, meta: { hem: c.hem } });
};

/* ------------------------------------------------ tops */
const BOX = { half: [0.8, 0.19, 0.95, 0.186, 1.12, 0.174, 1.25, 0.187, 1.36, 0.19], deep: [0.8, 0.128, 0.95, 0.125, 1.12, 0.116, 1.25, 0.124, 1.36, 0.122] };
const ROOMY = { half: [0.8, 0.202, 0.95, 0.2, 1.12, 0.193, 1.25, 0.198, 1.36, 0.196], deep: [0.8, 0.138, 0.95, 0.137, 1.12, 0.131, 1.25, 0.134, 1.36, 0.128] };
const CREW = { w: 0.0745, f: 1.462, b: 1.519 }, SHORT = { end: 0.196, r: [0, 0.08, 0.09, 0.073, 0.2, 0.0725], sag: [0, 0.002, 0.2, 0.008] };
const LONG = (r0 = 0, end = ELBOW + 0.262) => ({ end, r: [0, 0.08 + r0, 0.1, 0.069 + r0, ELBOW, 0.057 + r0, ELBOW + 0.12, 0.052 + r0, ELBOW + 0.24, 0.041 + r0] });
const DRAPE = { along: 1.03, round: 1.035, sleeveAlong: 1.02, bend: 0.12 }, HEAVY = { along: 1.025, round: 1.02, sleeveAlong: 1.035, sleeveRound: 1.01, bend: 0.2 };
top('jersey', { ...BOX, off: 0.008, hem: 0.915, dip: 0.016, curve: 0.012, neck: CREW, sleeve: SHORT }, DRAPE, { neck: 0.017, cuff: 0.012 });
top('longsleeve', { ...BOX, off: 0.008, hem: 0.915, dip: 0.016, curve: 0.01, neck: CREW, sleeve: LONG() }, DRAPE, { neck: 0.017, cuff: 0.02 });
top('tee', { ...BOX, off: 0.009, hem: 0.925, neck: { w: 0.077, f: 1.456, b: 1.517 }, sleeve: { ...SHORT, end: 0.185 } }, { ...DRAPE, bend: 0.16 }, { neck: 0.019 });
top('oversize', { ...ROOMY, off: 0.012, hem: 0.872, neck: { w: 0.077, f: 1.464, b: 1.52 }, sleeve: { end: 0.238, r: [0, 0.088, 0.1, 0.081, 0.25, 0.081], sag: [0, 0.003, 0.25, 0.01] } }, { ...HEAVY, along: 1.035 }, { neck: 0.026 });
top('singlet', { ...BOX, off: 0.007, hem: 0.915, dip: 0.01, neck: { w: 0.088, f: 1.405, b: 1.468 }, hole: { a: -0.066, low: 1.3 } }, DRAPE, { neck: 0.011, cuff: 0.011, tris: 6200, seam: false });

/* Zips: teeth in the middle, tape either side. */
const zip = (from: number): { lines: Fn[]; at: Mat } => ({ lines: [x => abs(x) - 0.0032, x => abs(x) - 0.0095], at: (x, y, z) => (z < 0.02 || y > from ? 0 : abs(x) < 0.0032 ? MAT.zip : abs(x) < 0.0095 ? MAT.topRib : 0) });
/** A pouch or pocket seen through the cloth it is sewn to: rounded box, positive inside. */
const box = (x: number, y: number, hx: number, hy: number, r = 0.012) => { const a = abs(x) - hx + r, b = abs(y) - hy + r; return -(hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r); };
/** Hood lying down the back, open side up. */
const hood = (): MeshPiece => solids(() => { const pts: P3[] = [], up: P3[] = [], n = 40; for (let i = 0; i <= n; i++) { const a = ((i / n) * 2 - 1) * 2.62, b = cos(a / 2) ** 2; pts.push([sin(a) * lerp(0.07, 0.104, sstep(0.05, 0.6, b)), lerp(1.462, 1.518, sstep(0, 0.7, b)) - 0.036 * sstep(0.35, 1, b), lerp(0.094, -0.082, sstep(0, 1, b)) - 0.028 * sstep(0.72, 1, b)]); up.push([sin(a) * 0.6, lerp(0.6, 0.3, sstep(0.6, 1, b)), -cos(a) * 0.75]); } const w = (t: number) => { const b = sin(PI * t); return 0.011 + 0.054 * sstep(0.12, 0.98, b); }; return sweep(pts, w, t => 0.007 + 0.0135 * sstep(0.05, 0.8, sin(PI * t)), up, MAT.top, 14); }, 1500, (x, y, z) => borrow(x, min(y, 1.5), z, 0.05, 'trunk'), { tint: () => [1, 0], lod: [0.36, 0.13] });
const strings = (g: Garment, y1: number) => [1, -1].map(s => cord(g, [[s * 0.03, 1.448, 0.12], [s * 0.033, 1.42, 0.13], [s * 0.034, 1.38, 0.13], [s * 0.035, y1, 0.13]], 0.0026, MAT.string, { tris: 260, lift: 0.003 }));
const POUCH: Fn = (x, y, z) => (z < 0.02 ? -0.05 : min(box(x, y - 1.045, 0.12, 0.062), 0.182 - abs(x) - (y - 1.045) * 0.9));
top('hoodie', { ...ROOMY, off: 0.014, hem: 0.915, neck: { w: 0.08, f: 1.452, b: 1.512 }, sleeve: LONG(0.012) }, HEAVY, { neck: 0.012, cuff: 0.045, hem: 0.045, hemMat: MAT.topRib, lines: [POUCH], raise: (x, y, z) => 0.0045 * sstep(-0.002, 0.004, POUCH(x, y, z)), more: g => [hood(), ...strings(g, 1.31)] });
top('crophoodie', { ...ROOMY, off: 0.014, hem: 1.035, neck: { w: 0.08, f: 1.452, b: 1.512 }, sleeve: LONG(0.013) }, HEAVY, { neck: 0.012, cuff: 0.045, hem: 0.035, hemMat: MAT.topRib, more: g => [hood(), ...strings(g, 1.33)] });
{ const z = zip(9); top('bomber', { ...ROOMY, off: 0.015, hem: 0.94, neck: { w: 0.08, f: 1.527, b: 1.572, stand: true }, sleeve: LONG(0.016) }, { ...HEAVY, along: 1.05, sleeveAlong: 1.06 }, { neck: 0.032, cuff: 0.045, hem: 0.048, hemMat: MAT.topRib, lines: z.lines, body: (x, y, q) => z.at(x, y, q) || MAT.top }); }
{ const z = zip(9), out: Fn = (x, y, q) => (abs(x) < 0.1 || (armU(x, y) > 0 && abs(x) < 0.34) ? 0.05 : abs(armSide(x, y, q))), stripe: Fn = (x, y, q) => out(x, y, q) - 0.024, rail: Fn = (x, y, q) => out(x, y, q) - 0.009, two: Mat = (x, y, q) => (stripe(x, y, q) < 0 && rail(x, y, q) > 0 ? MAT.top2 : 0);
  top('track', { ...BOX, off: 0.011, hem: 0.925, neck: { w: 0.08, f: 1.53, b: 1.574, stand: true }, sleeve: LONG(0.006) }, HEAVY, { neck: 0.03, cuff: 0.03, hem: 0.03, hemMat: MAT.topRib, lines: [...z.lines, stripe, rail], body: (x, y, q) => z.at(x, y, q) || two(x, y, q) || MAT.top, arm: (x, y, q) => two(x, y, q) || MAT.sleeve }); }
{ // Baffles: soft tubes round the body with a stitched line between.
  const z = zip(9), quilt: Fn = (x, y, q) => { const p = ((y - 0.93 + 0.02 * abs(x)) / 0.072) % 1; return (0.006 + 0.014 * sin(PI * clamp(p < 0 ? p + 1 : p)) ** 0.7) * sstep(0.006, 0.03, abs(x) + (q < 0 ? 1 : 0)); };
  top('puffer', { ...ROOMY, off: 0.016, hem: 0.925, neck: { w: 0.08, f: 1.534, b: 1.578, stand: true }, sleeve: LONG(0.002) }, { ...HEAVY, bend: 0.3 }, { neck: 0.03, neckMat: MAT.top, cuff: 0.03, cuffMat: MAT.sleeve, hem: 0.014, hemMat: MAT.topRib, seam: false, lines: z.lines, body: (x, y, q) => z.at(x, y, q) || MAT.top, raise: (x, y, q) => quilt(x, y, q) * sstep(0.002, -0.02, armhole(x, y)) * sstep(1.52, 1.47, y), tris: 12500 }); }
{ // Work vest over a warm shirt: two hoops and two braces of silver tape.
  const lo: Fn = (_x, y) => abs(y - 1.02) - 0.024, hi: Fn = (_x, y) => abs(y - 1.14) - 0.024, br: Fn = (x, y) => (y < 1.16 ? 0.05 : abs(abs(x) - 0.112) - 0.021), z = zip(1.42);
  top('hivis', { ...ROOMY, off: 0.013, hem: 0.92, neck: { w: 0.082, f: 1.43, b: 1.512 }, sleeve: LONG(0.004) }, HEAVY, { neck: 0.01, cuff: 0.03, cuffMat: MAT.sleeve, hem: 0.01, hemMat: MAT.topRib, lines: [lo, hi, br, ...z.lines], raise: (x, y) => 0.005 * sstep(0.004, -0.004, armhole(x, y)), body: (x, y, q) => z.at(x, y, q) || (min(lo(x, y, q), hi(x, y, q), br(x, y, q)) < 0 ? MAT.reflect : MAT.top) }); }
{ // Checked wool: half placket, buttons, a short stand collar, long tails.
  const pl: Fn = (x, y, z) => (z < 0.02 ? 0.05 : max(abs(x) - 0.016, 1.24 - y));
  top('swanny', { ...ROOMY, off: 0.014, hem: 0.845, dip: 0.03, curve: 0.05, neck: { w: 0.08, f: 1.527, b: 1.572, stand: true }, sleeve: LONG(0.012) }, { ...HEAVY, bend: 0.28 }, { neck: 0.03, neckMat: MAT.top, cuff: 0.035, cuffMat: MAT.sleeve, lines: [pl], raise: (x, y, z) => 0.0024 * sstep(0.001, -0.003, pl(x, y, z)), more: g => [button(g, [1.27, 1.325, 1.38, 1.43].map(y => [0, y, 0.15]), 0.0062, 0.0034, MAT.black)] }); }

/* ------------------------------------------------ legs */
const side: Fn = (x, _y, z) => (abs(x) < 0.12 ? 0.05 : z - 0.026);
interface Leg { band?: number; hem?: number; hemMat?: number; tris?: number; stripe?: number; raise?: Fn; lines?: Fn[]; mat?: Mat; seam?: Fn; more?: () => MeshPiece[]; also?: (x: number, y: number, z: number) => boolean }
/** A flag in the second paint says how deep under a shirt this is; the shader draws that a touch further away (VERT_UNDER in material.ts). */
const legs = (name: string, c: LegCut, s: Ease, o: Leg) => {
  const g = legwear(c, s), { waist, end } = g.e, bw = o.band ?? 0.032, hw = o.hem ?? 0, st: Fn = (x, y, z) => (abs(x) < 0.1 || !o.stripe ? 0.05 : abs(z - legC(y)[1]) - o.stripe), W: Fn = (x, y, z) => waist(x, y, z) - bw, E: Fn = (x, y, z) => end(x, y, z) - hw, sm = o.seam ?? side;
  part('bottom-' + name, () => [bit(g, {
    lines: [W, ...(hw ? [E] : []), ...(o.stripe ? [st] : []), ...(o.lines ?? [])], mat: (x, y, z) => (W(x, y, z) < 0 ? MAT.bottomRib : hw && E(x, y, z) < 0 ? o.hemMat ?? MAT.bottomTrim : st(x, y, z) < 0 ? MAT.bottomTrim : o.mat?.(x, y, z) ?? MAT.bottom), raise: o.raise,
    th: 0.0024, rough: (_x, y) => y - 0.95, inner: MAT.bottomRib, inside: (_x, y) => (y < 0.85 ? 0.07 : 0.004), tint: (x, y, z) => [min(1, abs(sm(x, y, z)) / 0.031), sstep(0.76, 0.85, y)], tris: o.tris ?? 4600, lod: [0.32, 0.12], err: 0.006,
  }), ...(o.more?.() ?? [])], { ray: legField, hides: { reach: 0.1, edge: 0.045, skip: [MAT.inner, MAT.bottomRib], also: (x, y, z) => (y < c.waist - 0.006 && y > 0.86) || !!o.also?.(x, y, z) }, meta: { end: c.end } });
};
const FULL = [0.1, 0.055, 0.2, 0.06, 0.4, 0.075, 0.55, 0.082, 0.7, 0.1, 0.92, 0.095], SWAY = { round: 1.04, along: 1.015, bend: 0.2 };
legs('shorts', { off: 0.011, r: [0.58, 0.116, 0.7, 0.111, 0.8, 0.105, 0.92, 0.095], end: 0.626, waist: 0.985 }, SWAY, { stripe: 0.014 });
legs('stubbies', { off: 0.009, r: [0.7, 0.108, 0.8, 0.104, 0.92, 0.095], end: 0.742, waist: 0.985 }, { round: 1.015, along: 1.0, bend: 0.2 }, { band: 0.04, tris: 5000 });
legs('longshorts', { off: 0.013, r: [0.45, 0.112, 0.6, 0.118, 0.75, 0.113, 0.92, 0.096], end: 0.5, waist: 0.985 }, SWAY, { hem: 0.022, tris: 7600 });
legs('track', { off: 0.01, r: FULL, end: 0.152, waist: 0.985 }, { round: 1.02, along: 1.015, bend: 0.16 }, { tris: 9000, stripe: 0.011 });
legs('joggers', { off: 0.012, r: [0.14, 0.047, 0.19, 0.058, 0.27, 0.071, 0.4, 0.082, 0.55, 0.09, 0.7, 0.104, 0.92, 0.096], end: 0.148, waist: 0.985 }, { round: 1.02, along: 1.04, bend: 0.2 }, { hem: 0.04, hemMat: MAT.bottomRib, tris: 9000 });
legs('jeans', { off: 0.009, r: [0.1, 0.057, 0.2, 0.06, 0.4, 0.071, 0.55, 0.077, 0.7, 0.097, 0.92, 0.094], end: 0.15, waist: 0.985 }, { round: 1.01, along: 1.03, bend: 0.3 }, { band: 0.036, hem: 0.034, hemMat: MAT.bottomRib, tris: 9000 });
{ // Two bellows pockets on the thighs, each with a flap.
  const at: Fn = (x, y, z) => (abs(x) < 0.12 ? -0.05 : box(z - 0.03, y - 0.605, 0.062, 0.078, 0.01)), flap: Fn = (x, y, z) => (at(x, y, z) < 0 ? 0.05 : 0.645 - y);
  legs('cargo', { off: 0.012, r: [0.1, 0.06, 0.2, 0.068, 0.4, 0.082, 0.55, 0.09, 0.7, 0.106, 0.92, 0.096], end: 0.152, waist: 0.985 }, { round: 1.02, along: 1.03, bend: 0.26 }, { band: 0.036, tris: 10500, lines: [at, flap], seam: (x, y, z) => (at(x, y, z) > -0.012 ? min(abs(at(x, y, z)), abs(flap(x, y, z))) : side(x, y, z)), raise: (x, y, z) => 0.009 * sstep(-0.001, 0.006, at(x, y, z)) + 0.003 * sstep(0.002, -0.002, flap(x, y, z)) }); }
{ const g = skintight([-0.32, 0.05, -0.12], [0.32, 0.82, 0.2], 0.0032, [(_x, y) => y - 0.205, (_x, y) => 0.745 - y], 0.0085, 'trunk');
  legs('leggings', { off: 0.011, r: [0.62, 0.113, 0.72, 0.11, 0.8, 0.105, 0.92, 0.095], end: 0.68, waist: 0.985 }, SWAY, { also: (_x, y) => y > 0.225 && y < 0.72, more: () => [bit(g, { mat: MAT.legging, th: 0.0018, inside: 0.01, inner: MAT.legging, tint: () => [1, 0], tris: 3600, lod: [0.36, 0.13] })] }); }

/* Socks end inside the boot; nobody sees the toes. */
const HOOPS = [0.36, 0.378, 0.394, 0.412], hoop = (y: number) => (y > HOOPS[0] && y < HOOPS[1]) || (y > HOOPS[2] && y < HOOPS[3]);
const sock = (name: string, top: number, welt: number, o: { hoops?: boolean; raise?: Fn; off?: number } = {}) => {
  const e: Fn = (_x, y, z) => top - 0.1 * (z - 0.01) - y, w: Fn = (x, y, z) => e(x, y, z) - welt, g = skintight([-0.3, 0.02, -0.1], [0.3, top + 0.05, 0.16], (_x, y) => (o.off ?? 0.0038) + 0.0012 * sstep(0.14, 0.24, y), [e, (_x, y, z) => y - 0.055 + 0.1 * max(0, z - 0.06)], 0.008, 'trunk');
  part('sock-' + name, () => [bit(g, { lines: [w, ...(o.hoops ? HOOPS.map((h): Fn => (_x, y) => y - h) : [])], mat: (x, y, z) => (w(x, y, z) < 0 || (o.hoops && hoop(y)) ? MAT.sock2 : MAT.sock), raise: (x, y, z) => (o.raise?.(x, y, z) ?? 0) + 0.0008 * sstep(0.001, -0.001, w(x, y, z)), th: 0.0026, inside: 0.012, rough: (_x, y) => 0.12 - y, tint: () => [1, 0], tris: 2400, lod: [0.34, 0.13] })], { ray: legField, hides: { reach: 0.03, edge: 0.012, also: (x, y, z) => y > 0.1 && e(x, y, z) > 0.006 } });
};
sock('knee', 0.466, 0.026); sock('hooped', 0.466, 0.024, { hoops: true }); sock('crew', 0.25, 0.026); sock('ankle', 0.135, 0.016);
sock('slouch', 0.27, 0.02, { off: 0.006, raise: (_x, y, z) => 0.0055 * sstep(0.1, 0.14, y) * sstep(0.27, 0.24, y) * sin((y + 0.12 * z) * 175) });
