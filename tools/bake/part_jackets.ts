// Fleece, nylon, down and wool: everything with a hood, a collar, a zip or a second layer.
import { MAT, B } from '../../client/chars/rig.ts';
import { type P3, abs, clamp, cos, exp, lerp, max, min, pow, sin, sstep, PI } from './sdf.ts';
import { armA, armU } from './cloth.ts';
import { bodyW } from './weights.ts';
import { button, collar, cord, edging, panel, patch, strip, top, type Garment, type TopCut, type TopSim } from './garment.ts';
import { grid, lined, type Fn } from './sheet.ts';
import { BOX, clothMat, knitParts, seams, wear } from './part_tops.ts';
import type { MeshPiece } from './mesh.ts';

const cuffHold = (from: number): Fn => (x, y) => sstep(from - 0.09, from, armA(x, y)) * (armU(x, y) < 0.14 ? 1 : 0), foot = (y0: number): Fn => (_x, y) => sstep(y0 + 0.018, y0, y), both = (a: Fn, b: Fn): Fn => (x, y, z) => max(a(x, y, z), b(x, y, z));
/** Drawn round a gathered hem: full just above the rib, snug at it. */
const BLOUSE = (hem: number, w: number, d: number, rib: number): Pick<TopCut, 'half' | 'deep'> => ({ half: [hem, 0.192, hem + rib, 0.194, hem + rib + 0.05, w + 0.004, 1.2, w, 1.33, w - 0.01], deep: [hem, 0.139, hem + rib, 0.141, hem + rib + 0.05, d + 0.004, 1.2, d, 1.33, d - 0.014] });

/* ------------------------------------------------ hoods */
const spline = (k: number[][], t: number) => { const m = k.length - 1, x = clamp(t) * m, i = min(Math.floor(x), m - 1), f = x - i, a = k[max(0, i - 1)], b = k[i], c = k[i + 1], d = k[min(m, i + 2)]; return b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f * f * f)); };
// Sections [out from the neck axis, height] from the neck, up over the rim, and down the outside.
const FRONT = [[0.083, 1.385], [0.089, 1.42], [0.104, 1.436], [0.121, 1.425], [0.13, 1.398], [0.124, 1.362]], SIDE = [[0.079, 1.44], [0.085, 1.485], [0.101, 1.512], [0.123, 1.502], [0.137, 1.468], [0.132, 1.42]], BACK = [[0.084, 1.42], [0.102, 1.462], [0.129, 1.497], [0.166, 1.47], [0.178, 1.385], [0.128, 1.272]];
const hood = (mat: number = MAT.top): MeshPiece => ({
  solid: () => lined(grid(76, 26, (u, v0) => {
    const v = 1 - v0;
    const a = u * 2 * PI, w = 0.5 - 0.5 * cos(a), k = a > PI ? 2 * PI - a : a, m = w < 0.5 ? FRONT.map((q, i) => q.map((c, j) => lerp(c, SIDE[i][j], sstep(0, 0.5, w)))) : SIDE.map((q, i) => q.map((c, j) => lerp(c, BACK[i][j], sstep(0.5, 1, w)))), [r0, y0] = spline(m, v);
    // Where the two sides cross at the throat they dip; at the back the bag falls in soft swags.
    const dip = 0.03 * exp(-((k / 0.3) ** 2)) * sstep(0, 0.4, v), sw = sstep(1.7, 2.9, k) * sstep(0.42, 0.7, v), r = r0 + sw * (0.006 * sin(v * 24 - 1.5 * cos(a * 2)) + 0.004 * sin(a * 5 + v * 9)) + 0.003 * sin(a * 3 + 1.2) * sstep(0.3, 0.5, v), y = y0 - dip + 0.004 * sin(a * 2 + 0.7) * sstep(0.2, 0.5, v);
    return [sin(a) * r * 1.04, y, -0.03 + cos(a) * r * lerp(1.12, 1, w)];
  }, true, mat), { th: 0.004 }), tris: 2900, err: 0.0025, lod: [0.32, 0.12], bones: (x, y, z) => bodyW(x * 0.8, min(y, 1.4), z),
});
const cords = (g: Garment): MeshPiece[] => { const W: MeshPiece['bones'] = (x, y) => { const s = x > 0 ? 'L' : 'R', k = sstep(1.385, 1.35, y); return [[B['str' + s], k], [B.chest, 1 - k]]; }; return [1, -1].flatMap(s => { const L = s > 0 ? 0.15 : 0.132, at = (t: number): P3 => [s * (0.036 + 0.004 * sin(t * 5)), 1.392 - L * t, 0.13]; return [cord(g, Array.from({ length: 12 }, (_, i) => at(i / 11)), 0.0036, MAT.string, { lift: 0.007, bones: W, tris: 220 }), cord(g, [at(0.97), at(1.0), at(1.13)], 0.0052, MAT.metal, { lift: 0.007, bones: W, tris: 60 })]; }); };
/** Kangaroo pocket: stands off the cloth, open on the slanted sides. */
const pouch = (g: Garment, y0: number, y1: number): MeshPiece[] => [patch(g, (u, v) => { const a = u * 2 - 1, hw = lerp(0.118, 0.068, sstep(0.28, 1, v)); return [a * hw, lerp(y0, y1, v), 0.14]; }, { nu: 22, nv: 16, lift: (u, v) => 0.0028 + 0.0095 * pow(sin(PI * clamp(u)), 0.7) * sin(PI * clamp(v * 0.85 + 0.1)), th: 0.005, mat: MAT.top, tris: 900 })];

const HOOD: TopCut = { ...BLOUSE(0.872, 0.205, 0.15, 0.05), off: 0.015, hem: 0.872, neck: { w: 0.092, f: 1.385, b: 1.44 }, seam: 0.034, sleeve: { end: 0.492, r: [0, 0.088, 0.12, 0.088, 0.27, 0.08, 0.38, 0.072, 0.43, 0.055, 0.452, 0.039, 0.5, 0.037], sag: [0, 0.004, 0.3, 0.008, 0.44, 0] } };
const FLEECE: TopSim = { along: 1.05, round: 1.01, sleeveAlong: 1.0, sleeveRound: 1.02, bend: 0.34, hold: both(cuffHold(0.45), foot(0.918)) };
{ const g = top(HOOD, FLEECE); wear('hoodie', g, () => [...knitParts(g, { neckRib: 0.008, cuffRib: 0.042, hemRib: 0.05, th: 0.004 }), hood(), ...cords(g), ...pouch(g, 0.942, 1.108)]); }
{ const g = top({ ...HOOD, half: [1.02, 0.158, 1.066, 0.16, 1.11, 0.198, 1.2, 0.204, 1.33, 0.194], deep: [1.02, 0.122, 1.066, 0.124, 1.11, 0.15, 1.2, 0.15, 1.33, 0.134], hem: 1.026 }, { ...FLEECE, hold: both(cuffHold(0.45), foot(1.062)) }); wear('crophoodie', g, () => [...knitParts(g, { neckRib: 0.008, cuffRib: 0.042, hemRib: 0.042, th: 0.004, tris: 6800 }), hood(), ...cords(g)]); }

/* ------------------------------------------------ zipped jackets */
const zip = (g: Garment, y0: number, y1: number, fly: number): MeshPiece[] => [...(fly ? [strip(g, 0, fly, y0, y1, { lift: 0.0022, th: 0.0034, mat: MAT.topRib })] : []), strip(g, 0, 0.0052, y0, y1, { lift: 0.0044, th: 0.0032, mat: MAT.zip, minLod: 1 }), patch(g, (u, v) => [(u * 2 - 1) * 0.0045 * (1 + v), y1 - 0.034 + v * 0.026, 0.13], { nu: 2, nv: 2, lift: 0.0072, th: 0.003, mat: MAT.metal, tris: 40, minLod: 0 })];
{ const g = top({ ...BLOUSE(0.905, 0.212, 0.156, 0.052), off: 0.016, hem: 0.905, neck: { w: 0.083, f: 1.408, b: 1.452 }, seam: 0.022, sleeve: { end: 0.49, r: [0, 0.091, 0.12, 0.094, 0.27, 0.09, 0.38, 0.08, 0.425, 0.06, 0.445, 0.04, 0.5, 0.037], sag: [0, 0.004, 0.3, 0.012, 0.44, 0] } }, { along: 1.045, round: 1.03, sleeveAlong: 1.01, sleeveRound: 1.02, bend: 0.16, hold: both(cuffHold(0.443), foot(0.952)) });
  wear('bomber', g, () => [...knitParts(g, { neckRib: 0.007, cuffRib: 0.05, hemRib: 0.052, th: 0.005 }), ...zip(g, 0.912, 1.4, 0.013), collar(g, { gap: 0.1, lean: 0.071, th: 0.0065, mat: MAT.topRib, inner: MAT.topRib, path: t => [-0.004 - 0.004 * sin(t * PI) + 0.002 * t, -0.008 + 0.043 * t], rows: 5 }),
    // Utility pocket with a zip on the left sleeve, slanted welts at the hips.
    patch(g, (u, v) => { const a = 0.13 + v * 0.075, w = (u * 2 - 1) * 0.027, U = -0.09; return [0.178 + (a - U) * Math.SQRT1_2, 1.372 - (a + U) * Math.SQRT1_2, w]; }, { lift: 0.003, th: 0.0045, mat: MAT.sleeve, tris: 300 }), ...[1, -1].map(s => patch(g, (u, v) => [s * (0.108 + 0.034 * v + (u * 2 - 1) * 0.0085), 1.0 + v * 0.105, 0.13], { nu: 3, nv: 9, lift: 0.0026, th: 0.004, mat: MAT.top, tris: 140 }))]); }
{ // Track jacket: raglan stripes down the sleeve, tall zipped collar.
  const g = top({ ...BLOUSE(0.868, 0.186, 0.138, 0.03), off: 0.011, hem: 0.868, neck: { w: 0.083, f: 1.404, b: 1.45 }, seam: 0.006, sleeve: { end: 0.49, r: [0, 0.077, 0.12, 0.075, 0.27, 0.068, 0.4, 0.058, 0.445, 0.044, 0.47, 0.037, 0.5, 0.036] } }, { along: 0.985, round: 1.01, sleeveAlong: 0.99, sleeveRound: 1.01, bend: 0.16, hold: cuffHold(0.462) });
  const st: Fn = (x, y, z) => { const a = armA(x, y); return armU(x, y) > 0.0 || a < -0.06 ? 0.05 : abs(abs(z + 0.018) - 0.011) - 0.0055; }, m = clothMat(g);
  wear('track', g, () => [...knitParts(g, { neckRib: 0.007, cuffRib: 0.028, hemRib: 0.028, neckMat: MAT.top, lines: [st], mat: (x, y, z, w) => (st(x, y, z) < 0 ? MAT.top2 : m(x, y, z)) }), ...zip(g, 0.875, 1.4, 0), collar(g, { gap: 0.075, lean: 0.075, th: 0.0046, mat: MAT.top, inner: MAT.topRib, path: (t, a) => [-0.003 + 0.004 * t + 0.016 * t * t * exp(-((a / 0.9) ** 2)), -0.008 + 0.058 * t], rows: 6, spread: (t, a) => 0.02 * t * t * exp(-((a / 0.5) ** 2)) })]); }

/* ------------------------------------------------ vests over a sweatshirt */
const under = top({ ...BOX(0.158, 0.116), off: 0.0065, hem: 1.05, neck: { w: 0.082, f: 1.4, b: 1.455 }, sleeve: { end: 0.488, r: [0, 0.07, 0.12, 0.067, 0.27, 0.061, 0.4, 0.055, 0.445, 0.042, 0.465, 0.037, 0.5, 0.036] } }, { along: 1, sleeveAlong: 1.0, bend: 0.3, hold: cuffHold(0.45) });
/** Only what shows: the sleeves, the shoulders and the neck rib. */
const layer = (chest: number): MeshPiece[] => [panel(under, { keep: [(x, y, z) => max(min(armA(x, y) + 0.045, 0.115 - armU(x, y)), y - chest), (x, y, z) => under.e.neck(x, y, z) - 0.013, (x, y, z) => under.e.sleeve(x, y, z) - 0.033], tuck: (x, y, z) => min(under.e.neck(x, y, z) - 0.013, under.e.sleeve(x, y, z) - 0.033), mat: MAT.sleeve, seam: seams(under), tris: 4600, th: 0.003 }),
  edging(under, under.e.sleeve, { w: 0.04, th: 0.005, lift: 0.0022, mat: MAT.sleeve, tris: 1000, rows: 2 }), edging(under, under.e.neck, { w: 0.018, th: 0.0044, lift: 0.002, mat: MAT.sleeve, tris: 800, rows: 2 })];
{ // Seven fat down baffles; the quilting line pulls the cloth in and puckers it.
  const P = 0.079, ph = (y: number, x: number) => (y - 0.915 - 0.012 * abs(x) * 5 * 0) / P, chan = (y: number, x: number) => pow(abs(sin(ph(y, x) * PI)), 0.55), pucker: Fn = (x, _y, z) => sin(Math.atan2(x, z) * 34 + 2 * sin(Math.atan2(x, z) * 7));
  const relief: Fn = (x, y, z) => { const c = chan(y, x), edge = sstep(0.0, 0.03, g.e.arm(x, y, z)) * sstep(0.0, 0.02, g.e.neck(x, y, z)); return (0.02 * c - 0.003) * edge + 0.0022 * pucker(x, y, z) * (1 - c) * edge; };
  const g = top({ ...BOX(0.196, 0.146), off: 0.019, hem: 0.915, neck: { w: 0.083, f: 1.404, b: 1.452 }, armhole: { x: 0.172, low: 1.19 } }, { steps: 40, bend: 0.5, keep: 0.05, gap: 0.013, cell: 0.009, relief, polish: 1 });
  wear('puffer', g, () => [panel(g, { keep: [(x, y, z) => g.e.neck(x, y, z) - 0.003, (x, y, z) => g.e.arm(x, y, z) - 0.006, (x, y, z) => g.e.hem(x, y, z) - 0.01], seam: (x, y, z) => { const p = ph(y, x); return abs(p - Math.round(p)) * P; }, mat: MAT.top, th: 0.005, inside: () => 0, tris: 9000 }), edging(g, g.e.arm, { w: 0.013, th: 0.009, lift: 0.0026, mat: MAT.top, tris: 1300, rows: 2 }), edging(g, g.e.hem, { w: 0.016, th: 0.013, lift: 0.0026, mat: MAT.top, tris: 1300, rows: 2 }), edging(g, g.e.neck, { w: 0.008, th: 0.004, lift: 0.001, mat: MAT.top, tris: 700, rows: 1 }),
    ...zip(g, 0.918, 1.4, 0.0095), collar(g, { gap: 0.09, lean: 0.08, th: 0.013, mat: MAT.top, inner: MAT.inner, path: (t, a) => [-0.001 + 0.011 * pow(abs(sin(t * 2 * PI)), 0.6) + 0.006 * t, -0.01 + 0.068 * t], rows: 14, tris: 2200, spread: (t, a) => 0.012 * t * t * exp(-((a / 0.5) ** 2)) }), ...layer(1.42)], { cover: (x, y, z) => min(g.cover(x, y, z), under.cover(x, y, z)) }); }
{ // Hi-vis: light mesh vest, bound edges, two hoops and braces of tape.
  const g = top({ ...BOX(0.196, 0.142, 0.004), off: 0.015, hem: 0.865, dip: 0.01, neck: { w: 0.088, f: 1.37, b: 1.445, vee: 1.3 }, armhole: { x: 0.158, low: 1.16 } }, { along: 1.02, round: 1.015, bend: 0.1, gap: 0.0125 }), T = 0.024, l: Fn[] = [(_x, y) => abs(y - 1.0) - T, (x, y) => (y < 1.0 ? 0.05 : abs(abs(x) - 0.103) - 0.021)], reflect = (x: number, y: number, z: number) => (l[0](x, y, z) < 0 || l[1](x, y, z) < 0 ? MAT.reflect : MAT.top);
  wear('hivis', g, () => [panel(g, { keep: [(x, y, z) => g.e.neck(x, y, z) - 0.006, (x, y, z) => g.e.arm(x, y, z) - 0.006, (x, y, z) => g.e.hem(x, y, z) - 0.006], lines: l, mat: reflect, th: 0.003, inside: () => 0.06, tris: 5200 }), edging(g, g.e.neck, { w: 0.013, th: 0.005, lift: 0.0018, mat: MAT.top2, tris: 1000, rows: 1 }), edging(g, g.e.arm, { w: 0.013, th: 0.005, lift: 0.0018, mat: MAT.top2, tris: 1300, rows: 1 }), edging(g, g.e.hem, { w: 0.013, th: 0.005, lift: 0.0018, mat: MAT.top2, tris: 1200, rows: 1 }), ...zip(g, 0.872, 1.285, 0.011), ...layer(1.24)], { cover: (x, y, z) => min(g.cover(x, y, z), under.cover(x, y, z)) }); }

/* ------------------------------------------------ checked wool bush shirt */
{ const g = top({ half: [0.72, 0.222, 0.95, 0.212, 1.2, 0.2, 1.33, 0.19], deep: [0.72, 0.164, 0.95, 0.156, 1.2, 0.146, 1.33, 0.132], off: 0.016, hem: 0.755, dip: 0.03, curve: 0.035, neck: { w: 0.083, f: 1.402, b: 1.452 }, seam: 0.03, sleeve: { end: 0.478, r: [0, 0.088, 0.12, 0.088, 0.27, 0.083, 0.4, 0.075, 0.44, 0.055, 0.5, 0.05], sag: [0, 0.004, 0.3, 0.01, 0.45, 0.002] } }, { along: 1.02, round: 1.02, sleeveAlong: 1.0, bend: 0.36, hold: cuffHold(0.445) });
  const XS = [1.215, 1.255, 1.295, 1.335], lace = (s: number): P3[] => XS.flatMap((y, i): P3[] => [[(i % 2 ? -1 : 1) * s * 0.0145, y, 0.13], [0, y + 0.02, 0.13]]).slice(0, -1);
  wear('swanny', g, () => [...knitParts(g, { neckRib: 0.007, neckMat: MAT.top, cuffRib: 0.045, cuffMat: MAT.sleeve, hem: 0.026, th: 0.0048, tris: 8600 }),
    // A fold-over collar with long points, and a placket laced through eyelets.
    collar(g, { gap: 0.16, lean: 0.074, th: 0.0052, mat: MAT.top, rows: 10, tris: 2000, path: (t, a) => { const f = exp(-((a / 0.75) ** 2)), h = 0.034 - 0.006 * f, L = 0.05 + 0.034 * exp(-(((abs(a) - 0.42) / 0.36) ** 2)); return t < 0.4 ? [-0.004 + 0.004 * t, -0.008 + h * (t / 0.4)] : [0.0016 + 0.0135 * sin(min(1, (t - 0.4) / 0.25) * PI * 0.5) + (0.02 + 0.016 * f) * sstep(0.55, 1, t), h - 0.008 + 0.006 * sin(min(1, (t - 0.4) / 0.2) * PI) - L * pow((t - 0.4) / 0.6, 1.25)]; }, spread: (t, a) => 0.02 * sstep(0.4, 1, t) * exp(-(((abs(a) - 0.3) / 0.4) ** 2)) }),
    strip(g, 0, 0.021, 1.19, 1.392, { lift: 0.0024, th: 0.0048, mat: MAT.top }), strip(g, 0, 0.0022, 1.205, 1.392, { lift: 0.0044, th: 0.003, mat: MAT.inner, minLod: 1 }), ...[1, -1].map(s => cord(g, lace(s), 0.0026, MAT.string, { lift: 0.0085, tris: 200 })), button(g, XS.flatMap(y => [[0.0145, y, 0.13], [-0.0145, y, 0.13]]), 0.0045, 0.0062, MAT.metal, 0),
    ...[1, -1].map(s => patch(g, (u, v) => [s * (0.085 + (u * 2 - 1) * 0.04), 1.16 + v * 0.09, 0.13], { lift: 0.0024, th: 0.0048, mat: MAT.top, tris: 260 }))]); }
