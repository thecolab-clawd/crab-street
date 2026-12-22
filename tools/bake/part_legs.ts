// Shorts, trousers, leggings and socks.
import { part } from './parts.ts';
import { MAT } from '../../client/chars/rig.ts';
import { type P3, type Sdf, abs, clamp, cos, hypot, lerp, max, min, sin, smin, sstep, PI } from './sdf.ts';
import { foot, leg } from './body.ts';
import { bodyW } from './weights.ts';
import { button, cord, edging, field, fold, folds, legs, mirrored, panel, patch, type LegCut, type LegSim, type Legwear } from './garment.ts';
import { skin, type Fn } from './sheet.ts';
import type { MeshPiece } from './mesh.ts';

interface Trim { band?: number; bandMat?: number; hem: number; hemMat?: number; hemRib?: boolean; stripe?: Fn; stripeMat?: number; tris?: number; th?: number; fly?: boolean }
const make = (name: string, c: LegCut, s: LegSim, t: Trim, more: (g: Legwear) => MeshPiece[] = () => [], cover?: Sdf) => {
  const g = legs(c, s); part('bottom-' + name, () => [...pieces(g, t), ...more(g)], { cover: cover ? (x, y, z) => min(g.cover(x, y, z), cover(x, y, z)) : g.cover, ray: field, meta: { end: c.end } }); return g;
};
const pieces = (g: Legwear, t: Trim): MeshPiece[] => {
  const { waist, end } = g.e, w = t.band ?? 0.034, th = t.th ?? 0.0028, lap = 0.007, short = g.c.end > 0.4, side: Fn = (x, _y, z) => (abs(x) < 0.09 ? 0.05 : z + 0.006), seam: Fn = (x, y, z) => { const a = side(x, y, z), b = y < 0.84 && abs(x) < 0.09 ? z + 0.004 : 0.05, m = y > 0.83 ? x : 0.05; return [a, b, m].reduce((q, v) => (abs(v) < abs(q) ? v : q)); };
  return [
    panel(g, { keep: [(x, y, z) => waist(x, y, z) - w + lap, (x, y, z) => end(x, y, z) - t.hem + lap], tuck: (x, y, z) => min(waist(x, y, z) - w, end(x, y, z) - t.hem) + lap, seam, lines: t.stripe ? [t.stripe] : [], mat: t.stripe ? (x, y, z) => (t.stripe!(x, y, z) < 0 ? t.stripeMat ?? MAT.bottomTrim : MAT.bottom) : MAT.bottom, th, inside: (_x, y) => (y < 0.8 && short ? 0.08 : 0.004), tris: t.tris ?? (short ? 4600 : 6600) }),
    edging(g, waist, { w, th: 0.0046, lift: 0.0016, mat: t.bandMat ?? MAT.bottomRib, tris: 1300, rows: 2, pitch: 0.0125 }),
    edging(g, end, { w: t.hem, th: t.hemRib ? 0.0052 : th * 1.5, lift: t.hemRib ? 0.0022 : 0.0008, mat: t.hemMat ?? MAT.bottom, inner: t.hemRib ? undefined : MAT.inner, tris: 1500, rows: t.hemRib ? 3 : 2 }),
  ];
};
/** Two loose ends hanging from the waistband. */
const drawcord = (g: Legwear): MeshPiece[] => { const W = g.c.waist; return [cord(g, Array.from({ length: 12 }, (_, i): P3 => { const a = (i / 11) * PI * 2; return [sin(a) * 0.022 * (1 - 0.25 * cos(a)), W - 0.022 + 0.0085 * sin(a * 2), 0.12]; }), 0.0026, MAT.string, { lift: 0.0042, minLod: 0 }), ...[1, -1].map(sd => cord(g, Array.from({ length: 9 }, (_, i): P3 => { const t = i / 8; return [sd * (0.004 + 0.02 * t + 0.004 * sin(t * 4)), W - 0.023 - (sd > 0 ? 0.088 : 0.074) * t, 0.12]; }), 0.0027, MAT.string, { lift: 0.0042, minLod: 0 }))]; };
const stripe = (w: number, at = -0.006): Fn => (x, y, z) => (abs(x) < 0.1 ? 0.05 : abs(z - at) - w);
/** Rounded rectangle on the pattern: centre and half sizes in (across, up), sent to 3D by `to`. */
const rr = (hu: number, hv: number, to: (a: number, b: number) => P3, point = 0) => (u: number, v: number): P3 => { let a = u * 2 - 1, b = v * 2 - 1; const k = 0.12 * a * a * b * b; a *= 1 - k; b *= 1 - k; return to(a * hu, b * hv - (b < 0 ? point * cos(a * 1.5) * b * b : 0)); };

make('shorts', { off: 0.011, r: [0.5, 0.119, 0.62, 0.114, 0.75, 0.105, 0.87, 0.093], end: 0.578, waist: 1.0, oval: 1.0 }, { round: 1.03, along: () => 1.02, bend: 0.1 }, { hem: 0.016, stripe: stripe(0.017) }, drawcord);
make('stubbies', { off: 0.009, r: [0.6, 0.108, 0.74, 0.104, 0.87, 0.093], end: 0.728, waist: 1.0 }, { round: 1.015, along: () => 1.01, bend: 0.2 }, { hem: 0.024, band: 0.038, bandMat: MAT.bottom, tris: 3600 }, g => [...backPockets(g), button(g, [[0, 0.981, 0.12]], 0.0075, 0.004, MAT.metal)]);
make('longshorts', { off: 0.013, r: [0.4, 0.122, 0.55, 0.118, 0.7, 0.111, 0.87, 0.095], end: 0.45, waist: 1.0, low: 0.445, shift: [0.43, -0.026, 0.6, -0.006] }, { round: 1.06, along: () => 0.96, bend: 0.13 }, { hem: 0.02, hemMat: MAT.bottomTrim, stripe: stripe(0.024), tris: 5200 }, drawcord);

/* Knee and seat creases are drawn: broad pulls behind the knee, whiskers from the crotch. */
const KNEE = mirrored(folds([fold([[0.07, 0.535, -0.05], [0.108, 0.518, -0.075], [0.15, 0.532, -0.05]], 0.0115, 0.0055), fold([[0.066, 0.492, -0.04], [0.108, 0.478, -0.075], [0.158, 0.49, -0.04]], 0.0125, 0.006), fold([[0.072, 0.446, -0.045], [0.112, 0.44, -0.08], [0.15, 0.455, -0.05]], 0.011, 0.004), fold([[0.07, 0.455, 0.05], [0.1, 0.446, 0.07], [0.135, 0.452, 0.06]], 0.011, 0.0036)]));
const WHISK = mirrored(folds([fold([[0.03, 0.845, 0.085], [0.085, 0.866, 0.098], [0.145, 0.895, 0.07]], 0.0105, 0.0048), fold([[0.03, 0.822, 0.085], [0.085, 0.832, 0.1], [0.15, 0.85, 0.075]], 0.0105, 0.0046), fold([[0.035, 0.79, 0.085], [0.09, 0.793, 0.1], [0.14, 0.802, 0.085]], 0.011, 0.0034), fold([[0.03, 0.815, -0.09], [0.085, 0.806, -0.11], [0.145, 0.815, -0.08]], 0.0125, 0.0045)]));
const CREASE: Fn = (x, y, z) => KNEE(x, y, z) + WHISK(x, y, z);
const ANKLE = mirrored(folds([fold([[0.07, 0.232, 0.01], [0.112, 0.215, 0.05], [0.165, 0.236, 0.0]], 0.011, 0.006), fold([[0.16, 0.19, 0.02], [0.115, 0.178, 0.05], [0.065, 0.196, 0.0]], 0.0105, 0.0065), fold([[0.07, 0.262, -0.04], [0.112, 0.246, -0.085], [0.16, 0.268, -0.04]], 0.0115, 0.0055), fold([[0.07, 0.205, -0.045], [0.112, 0.192, -0.085], [0.16, 0.212, -0.045]], 0.0105, 0.006)]));
const stack = (y0: number, y1: number, k: number): Fn => (_x, y) => 1 + k * sstep(y1, lerp(y0, y1, 0.6), y) * sstep(y0 - 0.02, y0, y);

const jog: LegCut = { off: 0.013, r: [0.12, 0.05, 0.165, 0.05, 0.205, 0.06, 0.34, 0.068, 0.5, 0.071, 0.7, 0.094, 0.87, 0.093], end: 0.12, waist: 1.0 };
make('joggers', jog, { along: stack(0.16, 0.36, 0.05), round: 1.02, bend: 0.17, hold: (_x, y) => sstep(0.175, 0.155, y), relief: (x, y, z) => CREASE(x, y, z) + 0.8 * ANKLE(x, y - 0.012, z) }, { hem: 0.042, hemMat: MAT.bottomRib, hemRib: true }, drawcord);
/** Inside a gumboot: snug below the rim, a soft blouse just above it. */
const tuck = (n: string, t: Trim, more?: (g: Legwear) => MeshPiece[]) => make(n + '-tucked', { off: 0.009, r: [0.3, 0.056, 0.35, 0.06, 0.41, 0.085, 0.5, 0.086, 0.7, 0.104, 0.87, 0.095], end: 0.3, waist: 1.0 }, { along: stack(0.36, 0.52, 0.12), bend: 0.17, hold: (_x, y) => sstep(0.375, 0.355, y), relief: CREASE }, { ...t, hem: 0.012, hemMat: MAT.bottom, hemRib: false, tris: 5000 }, more);
tuck('joggers', { hem: 0 }, drawcord);
const TWO: Fn = (x, y, z) => (abs(x) < 0.1 ? 0.05 : abs(abs(z + 0.006) - 0.0105) - 0.0052);
make('track', { off: 0.012, r: [0.07, 0.066, 0.3, 0.068, 0.5, 0.073, 0.7, 0.096, 0.87, 0.093], end: 0.08, waist: 1.0, oval: 1.1 }, { along: () => 0.98, round: 1.01, bend: 0.2, relief: (x, y, z) => KNEE(x, y, z) + 0.6 * ANKLE(x, y + 0.04, z) }, { hem: 0.016, stripe: TWO }, drawcord); tuck('track', { hem: 0, stripe: TWO }, drawcord);

/* Denim: five pockets, belt loops, fly, turn-ups. */
const backPockets = (g: Legwear): MeshPiece[] => [1, -1].map(s => patch(g, rr(0.037, 0.043, (a, b) => [s * (0.069 + a - b * 0.06), 0.9 + b, -0.13], 0.016), { lift: 0.0016, th: 0.0026, mat: MAT.bottom, nu: 10, nv: 10, tris: 260 }));
const five = (g: Legwear): MeshPiece[] => [...backPockets(g),
  ...[[0.052, 1], [-0.052, 1], [0.125, 0], [-0.125, 0], [0.0, -1]].map(([x, f]) => patch(g, rr(0.0055, 0.022, (a, b) => (f === 0 ? [Math.sign(x) * 0.15, 0.98 + b, a - 0.03] : [x + a, 0.98 + b, 0.13 * f])), { lift: 0.0034, th: 0.0024, mat: MAT.bottom, nu: 2, nv: 5, tris: 44, minLod: 0 })), button(g, [[0.004, 0.983, 0.12]], 0.0082, 0.0042, MAT.metal),
  // Fly and front pocket openings are raised double seams.
  cord(g, [0, 0.25, 0.5, 0.75, 1].map((t): P3 => [0.021 * (1 - t * t * t) + 0.001, 0.962 - 0.105 * t, 0.12]), 0.0013, MAT.bottomTrim, { lift: 0.0003, minLod: 0, seg: 4, tris: 60 }), ...[1, -1].map(s => cord(g, [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): P3 => [s * (0.082 + 0.058 * t * t), 0.964 - 0.062 * sin(t * PI * 0.5), 0.12 - 0.09 * t]), 0.0019, MAT.bottom, { lift: 0.0007, minLod: 0, seg: 5, tris: 90 }))];
const jean: LegCut = { off: 0.008, r: [0.1, 0.066, 0.25, 0.066, 0.42, 0.071, 0.52, 0.072, 0.7, 0.094, 0.87, 0.092], end: 0.108, waist: 1.0, oval: 1.04 };
make('jeans', jean, { along: stack(0.15, 0.36, 0.07), bend: 0.26, keep: 0.012, hold: (_x, y) => sstep(0.17, 0.14, y), relief: (x, y, z) => CREASE(x, y, z) + ANKLE(x, y, z) }, { hem: 0.034, hemMat: MAT.bottomRib, hemRib: true, band: 0.036, bandMat: MAT.bottom, th: 0.0034 }, five); tuck('jeans', { hem: 0, band: 0.036, bandMat: MAT.bottom }, five);

/* Cargo: bellows pockets with buttoned flaps. */
const cargo = (g: Legwear): MeshPiece[] => [...backPockets(g), ...[1, -1].flatMap(s => { const to = (cy: number) => (a: number, b: number): P3 => [s * (0.21 - 1.6 * a * a), cy + b, -0.004 + a]; return [patch(g, rr(0.047, 0.056, to(0.655)), { lift: (u, v) => 0.0035 + 0.0085 * sstep(0, 0.16, min(u, 1 - u, v + 0.03, 1.05 - v)), th: 0.007, mat: MAT.bottom, tris: 420 }), patch(g, rr(0.0505, 0.0185, to(0.703), 0.004), { lift: 0.0148, th: 0.0036, mat: MAT.bottom, nv: 6, tris: 260 }), patch(g, rr(0.004, 0.052, (a, b) => to(0.65)(a, b)), { lift: 0.0138, th: 0.0032, mat: MAT.bottom, nu: 2, nv: 9, tris: 90, minLod: 0 })]; })];
make('cargo', { off: 0.013, r: [0.09, 0.07, 0.25, 0.075, 0.42, 0.079, 0.52, 0.08, 0.7, 0.101, 0.87, 0.094], end: 0.095, waist: 1.0, oval: 1.06 }, { along: () => 0.98, round: 1.01, bend: 0.28, relief: (x, y, z) => CREASE(x, y, z) + 0.8 * ANKLE(x, y + 0.02, z) }, { hem: 0.02, band: 0.036, bandMat: MAT.bottom, th: 0.0032 }, cargo); tuck('cargo', { hem: 0, band: 0.036, bandMat: MAT.bottom }, cargo);

/* Leggings under loose shorts. */
const tight = legs({ off: 0.0022, r: [0, 0.001, 1, 0.001], end: 0.128, waist: 0.93 }, { steps: 0, gap: 0.002 });
make('leggings', { off: 0.012, r: [0.5, 0.118, 0.66, 0.112, 0.76, 0.106, 0.87, 0.094], end: 0.648, waist: 1.0 }, { round: 1.03, along: () => 1.02, bend: 0.1, gap: 0.0075 }, { hem: 0.014, stripe: stripe(0.015), tris: 4000 }, g => [
  panel(tight, { keep: [(_x, y) => 0.725 - y, (_x, y) => y - 0.135], tuck: (_x, y) => y - 0.137, mat: MAT.legging, seam: (x, y, z) => (abs(x) < 0.11 ? 0.05 : z + 0.02 - 0.05 * sin(y * 7)), tris: 3000, lod: [0.4, 0.16] }), edging(tight, tight.e.end, { w: 0.013, th: 0.0024, lift: 0.0002, mat: MAT.legging, tris: 420, rows: 1 }), ...drawcord(g)], tight.cover);

/* ------------------------------------------------ socks: knitted tubes with a turned welt */
const footLeg: Sdf = (x, y, z) => { const X = abs(x); let d = leg(X, y, z); if (y < 0.24) d = smin(d, foot(X, y, z), 0.02); return y < 0.11 ? smin(d, hypot(X - clamp(X, 0.12, 0.15), (y - 0.024) * 1.3, z - clamp(z, 0.08, 0.128)) - 0.024, 0.02) : d; };
const sock = (n: string, top: number, welt: number, o: { off?: number; slump?: Fn; mats?: (r: number[]) => number } = {}) => {
  const f: Sdf = (x, y, z) => footLeg(x, y, z) - (o.off ?? 0.0052) - (o.slump?.(x, y, z) ?? 0); let made: ReturnType<typeof skin> | null = null, e: Fn = (_x, y, z) => top - 0.12 * z * (top < 0.2 ? 1 : 0) - y;
  const g = { sheet: () => { if (made) return made; const m = skin(f, [-0.24, -0.01, -0.15], [0.24, top + 0.05, 0.22], o.slump ? 0.0055 : 0.0075); return made = cutTop(m, e); }, bones: bodyW };
  part('sock-' + n, () => [panel(g, { keep: [(x, y, z) => e(x, y, z) - welt + 0.006], tuck: (x, y, z) => e(x, y, z) - welt + 0.006, mat: MAT.sock, tris: o.slump ? 4200 : top > 0.3 ? 3200 : 2000, th: 0.003, lines: o.mats ? [0.352, 0.37, 0.386, 0.404].map((h): Fn => (_x, y) => y - h) : [], ...(o.mats ? { mat: (x: number, y: number, z: number) => o.mats!([x, y, z]) } : {}) }), edging(g, e, { w: welt, th: 0.0044, lift: 0.0018, mat: MAT.sock, tris: 760, rows: 2, pitch: 0.0095 })], { ray: field, cover: (x, y, z) => max(f(x, y, z) - 0.002, 0.02 - e(x, y, z)) });
};
import { cut } from './sheet.ts';
const cutTop = (m: ReturnType<typeof skin>, e: Fn) => cut(m, (x, y, z) => -e(x, y, z));
sock('ankle', 0.138, 0.017); sock('crew', 0.262, 0.03); sock('knee', 0.452, 0.034); sock('hooped', 0.452, 0.03, { mats: ([, y]) => ((y > 0.352 && y < 0.37) || (y > 0.386 && y < 0.404) ? MAT.sock2 : MAT.sock) });
/** Three fat rolls, each tilted its own way, gathered over the ankle. */
sock('slouch', 0.248, 0.024, { off: 0.0058, slump: (x, y, z) => { const a = Math.atan2(abs(x) - 0.115, z + 0.02), t = (y - 0.118 + 0.007 * sin(a + (x > 0 ? 0.6 : 2.4)) + 0.003 * sin(a * 2 + 1)) / 0.034; return sstep(0.1, 0.132, y) * sstep(0.245, 0.218, y) * 0.0125 * Math.pow(0.5 - 0.5 * cos(t * 2 * PI), 0.7); } });
