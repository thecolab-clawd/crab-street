import { part, box3 } from './parts.ts';
import { MAT, B } from '../../client/chars/rig.ts';
import { type P3, type Sdf, abs, bump, clamp, cone, curve, ellipsoid, hypot, lerp, max, min, noise, sin, smax, smin, sstep, ssub, tube, tubeD, PI, box, exp } from './sdf.ts';
import { arm, torso } from './body.ts';
import { armA, armU, bandS, crease, makeTop, seamE, sleeveW, topPieces, topW, bodySkin, type Crease, type Top, type TopSpec } from './cloth.ts';
import { bodyW, type W } from './weights.ts';
import type { Piece } from './mesh.ts';

const both = (c: Crease): Crease[] => [c, { ...c, t: { pts: c.t.pts.map(p => [-p[0], p[1], p[2]] as unknown as P3), r: c.t.r, lo: [-c.t.hi[0], c.t.lo[1], c.t.lo[2]], hi: [-c.t.lo[0], c.t.hi[1], c.t.hi[2]] } }];
/** Pulls that every shirt has: armpit to breastbone, across the belly, and down the back. */
const PULLS = [...both(crease([[0.15, 1.28, 0.055], [0.1, 1.25, 0.095], [0.05, 1.2, 0.108]], 0.014, 0.0062)), ...both(crease([[0.155, 1.25, 0.05], [0.115, 1.19, 0.088], [0.07, 1.11, 0.106]], 0.015, 0.0058)), ...both(crease([[0.15, 1.27, -0.07], [0.1, 1.2, -0.105], [0.05, 1.1, -0.11]], 0.016, 0.006)),
  crease([[0.12, 1.06, 0.08], [0.02, 1.03, 0.108], [-0.09, 1.055, 0.092]], 0.014, 0.0052), crease([[-0.13, 1.12, 0.07], [-0.05, 1.085, 0.106], [0.04, 1.1, 0.108]], 0.013, 0.0046)];
const define = (name: string, spec: TopSpec, o: Parameters<typeof topPieces>[1] = {}, extra: (t: Top) => Piece[] = () => []) => { const t = makeTop({ creases: PULLS, ...spec }); part('top-' + name, () => [...topPieces(t, o), ...extra(t)], { cover: t.cover }); return t; };
const RX = [0.8, 0.178, 0.95, 0.17, 1.05, 0.159, 1.2, 0.161, 1.36, 0.153], RZ = [0.8, 0.136, 0.95, 0.129, 1.05, 0.119, 1.2, 0.117, 1.36, 0.1];
const add = (a: readonly number[], v: number) => a.map((q, i) => (i & 1 ? q + v : q));
const slim = (n: Sdf, y0: number, y1: number, cell: number, tris: number, mat: Piece['mat'], bones: Piece['bones'], x = 0.3, z = 0.26): Piece => ({ sdf: n, ...box3(x, y0, y1, -z, z), cell, tris, lod: [0.35, 0.12], mat, bones, ao: 0.7, slack: 1.4 });
/** Zip or placket: a strip lying on the front of the cloth. */
const strip = (t: Top, hw: number, ht: number, y0: number, y1: number, mat: number, tris = 500, x0 = 0): Piece => slim((x, y, z) => (z < 0 ? 1 : max(bandS(x - x0, t.f(x, y, z) - 0.001, hw, ht, 0.002), y0 - y, y - y1)), y0 - 0.01, y1 + 0.01, 0.0026, tris, mat, topW(t.s.hem), 0.05);
const teeth = (t: Top, y0: number, y1: number): Piece => ({ ...slim((x, y, z) => (z < 0 ? 1 : max(bandS(x, t.f(x, y, z) - 0.0032, 0.0042, 0.0026, 0.001), y0 - y, y - y1)), y0, y1, 0.002, 500, MAT.zip, topW(t.s.hem), 0.03), minLod: 1 });
const seam = (t: Top, d: (x: number, y: number, z: number) => number, y0: number, y1: number): Piece => ({ ...slim((x, y, z) => bandS(d(x, y, z), t.f(x, y, z), 0.0022, 0.0026, 0.0018), y0, y1, 0.0026, 700, MAT.topRib, topW(t.s.hem)), minLod: 0 });
void seam;

/* Tees */
define('tee', { off: 0.011, rx: add(RX, 0.004), rz: add(RZ, 0.003), hem: 0.865, hemDip: 0.012, sleeve: { end: 0.185, r: [0, 0.07, 0.1, 0.066, 0.2, 0.069] } }, { cuff: 0.008, hemBand: 0.008 });
define('oversize', { off: 0.02, rx: add(RX, 0.03), rz: add(RZ, 0.02), hem: 0.795, hemDip: 0.015, neckR: 0.08, fold: 1.5, thick: 0.0055, sleeve: { end: 0.275, r: [0, 0.082, 0.12, 0.081, 0.3, 0.086], bunch: [[0.1, 0.06, 0.035, 0.004]] } }, { cuff: 0.01, hemBand: 0.01, collar: 0.012 });
define('longsleeve', { off: 0.01, rx: RX, rz: RZ, hem: 0.87, sleeve: { end: 0.485, r: [0, 0.066, 0.1, 0.06, 0.26, 0.05, 0.42, 0.041, 0.5, 0.036], bunch: [[0.27, 0.05, 0.026, 0.0055], [0.45, 0.035, 0.02, 0.004]] } }, { cuff: 0.016, hemBand: 0.008 });
/* Football jersey: contrast collar with a small vee insert, contrast cuffs, side panels. */
define('jersey', { off: 0.012, rx: add(RX, 0.01), rz: add(RZ, 0.006), hem: 0.85, hemDip: 0.015, vee: 0.045, fold: 1.25, sleeve: { end: 0.205, r: [0, 0.073, 0.1, 0.071, 0.22, 0.076] } }, { cuff: 0.011, hemBand: 0.006, collar: 0.0105 }, t => [
  slim((x, y, z) => { const ang = abs(Math.atan2(abs(x), z)), w = 0.012 + 0.05 * sstep(1.2, 0.86, y); return max(bandS((ang - 1.62) * 0.13, t.f(x, y, z) - 0.0012, w, 0.0032, 0.0022), y - 1.2 + 0.02, t.hemCut(x, y, z)); }, 0.82, 1.24, 0.004, 1300, MAT.topRib, topW(0.85), 0.32)]);
/* Singlet: deep armholes with binding. */
define('singlet', { off: 0.009, rx: add(RX, -0.001), rz: RZ, hem: 0.86, hemDip: 0.01, neckR: 0.086, neckY: 1.392, armhole: 0.013 }, { bindArm: true, hemBand: 0.007, tris: 6000 });

/* Hoods, strings, pouches */
const HOOD = tube(curve([[0, 1.392, 0.1], [0.052, 1.412, 0.078], [0.098, 1.448, 0.01], [0.082, 1.462, -0.075], [0, 1.458, -0.115]], 12), [0.017, 0.022, 0.031, 0.039, 0.042]);
const hood: Sdf = (x, y, z) => {
  const X = abs(x); let d = tubeD(X, y, z, HOOD); d = smin(d, ellipsoid(X, y, z, 0, 1.4, -0.128, 0.088, 0.085, 0.043), 0.03); d = ssub(d, ellipsoid(X, y, z, 0, 1.497, -0.07, 0.058, 0.05, 0.05), 0.014);
  return d - 0.0035 * noise(x * 16, y * 16, z * 16) - 0.0032 * sin((y + abs(x) * 0.5) * 130) * sstep(1.43, 1.38, y) * sstep(-0.05, -0.12, z);
};
const strings = (): Piece[] => { const T = tube(curve([[0.034, 1.4, 0.112], [0.037, 1.37, 0.126], [0.038, 1.32, 0.13], [0.036, 1.262, 0.129]], 10), 0.0042); return [{ sdf: (x, y, z) => { const X = abs(x), dy = x > 0 ? 0 : 0.016; let d = tubeD(X, y - dy, z, T); d = min(d, cone(X, y - dy, z, [0.036, 1.262, 0.129], [0.036, 1.243, 0.129], 0.0062, 0.0052)); return min(d, hypot(X - 0.034, y - 1.4, z - 0.113) - 0.0085); }, ...box3(0.06, 1.23, 1.42, 0.09, 0.15), cell: 0.002, tris: 700, lod: [0.35, 0.2], minLod: 1, mat: (_x, y) => (y > 1.394 ? MAT.metal : MAT.string), bones: (x, y) => { const s = x > 0 ? 'L' : 'R', k = sstep(1.4, 1.36, y); return [[B['str' + s], k], [B.chest, 1 - k]]; }, ao: 0.4 }]; };
const hoodPiece = (mat = MAT.top): Piece => ({ sdf: hood, ...box3(0.16, 1.3, 1.54, -0.2, 0.15), cell: 0.0036, tris: 2400, lod: [0.4, 0.14], mat: (x, y, z, _a, ny) => (ny > 0.3 && hypot(x, z + 0.07) < 0.052 && y > 1.42 ? MAT.inner : mat), bones: (x, y, z) => bodyW(x * 0.8, min(y, 1.4), z), ao: 1 });
const pouch = (t: Top, y0: number, y1: number): Piece => slim((x, y, z) => { if (z < 0) return 1; const X = abs(x), slant = 0.108 - 0.045 * clamp((y - y0 - 0.03) / (y1 - y0 - 0.03)), e = max(X - slant, y0 - y, y - y1); return bandS(e + 0.05, t.f(x, y, z) - 0.002 - 0.004 * sstep(0, -0.02, e), 0.05, 0.0065, 0.005); }, y0 - 0.02, y1 + 0.02, 0.0036, 1200, MAT.top, topW(t.s.hem), 0.14);
const HOODIE: TopSpec = { off: 0.021, rx: [0.88, 0.16, 0.95, 0.176, 1.1, 0.178, 1.24, 0.172, 1.36, 0.16], rz: [0.88, 0.122, 0.95, 0.137, 1.1, 0.134, 1.24, 0.128, 1.36, 0.108], hem: 0.875, thick: 0.007, fold: 1.4, neckR: 0.072, neckY: 1.43, disp: (x, y, z) => 0.0075 * exp(-(((y - 0.945) / 0.04) ** 2)) * (0.6 + sin(Math.atan2(x, z) * 9 + y * 60) * 0.8), sleeve: { end: 0.49, r: [0, 0.08, 0.12, 0.074, 0.27, 0.067, 0.42, 0.058, 0.462, 0.05, 0.5, 0.038], bunch: [[0.27, 0.06, 0.034, 0.0085], [0.42, 0.05, 0.028, 0.009], [0.13, 0.05, 0.04, 0.005]] } };
define('hoodie', HOODIE, { collar: false, hemBand: 0.026, cuff: 0.023, tris: 5200, sleeveTris: 4600 }, t => [hoodPiece(), ...strings(), pouch(t, 0.965, 1.105)]);
define('crophoodie', { ...HOODIE, hem: 1.035, rx: [1.0, 0.158, 1.06, 0.178, 1.2, 0.174, 1.36, 0.16], rz: [1.0, 0.124, 1.06, 0.138, 1.2, 0.13, 1.36, 0.108], disp: (x, y, z) => 0.006 * exp(-(((y - 1.09) / 0.035) ** 2)) * (0.6 + sin(Math.atan2(x, z) * 9 + y * 60) * 0.8) }, { collar: false, hemBand: 0.022, cuff: 0.023, tris: 4200, sleeveTris: 4600 }, () => [hoodPiece(), ...strings()]);

/* Jackets: stand collars, zips, ribbing. */
const standCollar = (t: Top, h: number, mat: number, flare = 0.1, open = 0): Piece => slim((x, y, z) => { const base = 1.462 - 0.5 * (z + 0.02), r = hypot(x, (z + 0.008) * 0.84) - 0.08 - flare * (y - base), gap = open && z > 0 ? open * clamp((y - base + 0.02) / h) + 0.004 - abs(x) : -1; return smax(smax(abs(r) - 0.0055, abs(y - base - h * 0.35) - h * 0.68, 0.005), gap, 0.004); }, 1.32, 1.56, 0.0032, 1500, mat, bodyW, 0.14, 0.16);
define('bomber', { ...HOODIE, nape: 0.75, off: 0.022, fold: 1.7, rx: [0.92, 0.158, 0.98, 0.182, 1.1, 0.186, 1.24, 0.176, 1.36, 0.16], rz: [0.92, 0.124, 0.98, 0.142, 1.1, 0.142, 1.24, 0.132, 1.36, 0.108], hem: 0.915, disp: (x, y, z) => 0.0085 * exp(-(((y - 0.985) / 0.045) ** 2)) * (0.6 + sin(Math.atan2(x, z) * 8 + y * 50) * 0.9), sleeve: { end: 0.485, r: [0, 0.084, 0.12, 0.082, 0.27, 0.078, 0.4, 0.07, 0.455, 0.056, 0.5, 0.037], bunch: [[0.27, 0.07, 0.036, 0.011], [0.41, 0.05, 0.03, 0.011], [0.12, 0.05, 0.04, 0.007]] } }, { collar: false, hemBand: 0.03, cuff: 0.026, sleeveTris: 4800 }, t => [standCollar(t, 0.034, MAT.topRib, 0.05, 0.012), strip(t, 0.011, 0.004, 0.93, 1.385, MAT.top), teeth(t, 0.9, 1.4), slim((x, y, z) => { if (x < 0 || armA(x, y) < 0.03) return 1; const a = armA(x, y) - 0.12, w = z - 0.028; return t.sleeve ? bandS(max(abs(a) - 0.036, abs(w) - 0.016) + 0.02, t.sleeve(x, y, z) - 0.001, 0.02, 0.0045) : 1; }, 1.2, 1.4, 0.003, 500, MAT.topRib, sleeveW, 0.42, 0.14)]);
define('track', { nape: 0.75, off: 0.016, rx: add(RX, 0.014), rz: add(RZ, 0.012), hem: 0.87, fold: 1.5, neckR: 0.074, neckY: 1.432, sleeve: { end: 0.488, r: [0, 0.074, 0.12, 0.068, 0.27, 0.06, 0.42, 0.05, 0.5, 0.038], bunch: [[0.27, 0.06, 0.032, 0.0075], [0.43, 0.04, 0.026, 0.0065]] } }, { collar: false, hemBand: 0.016, cuff: 0.015 }, t => [standCollar(t, 0.04, MAT.topRib, 0.04, 0.014), strip(t, 0.008, 0.003, 0.88, 1.4, MAT.topRib), teeth(t, 0.86, 1.41),
  ...[-1, 1].map(q => slim((x, y, z) => { const a = armA(x, y); return a < -0.02 ? 1 : max(bandS(z + 0.018 - q * 0.0105, min(t.sleeve!(x, y, z), a < 0.05 ? t.f(x, y, z) : 1) - 0.0006, 0.0056, 0.0026, 0.0016), armU(x, y) + 0.012, a - 0.468); }, 0.95, 1.5, 0.0032, 900, MAT.top2, sleeveW, 0.6, 0.09))]);
/* Puffer: quilted tubes, stand collar, over a grey sweatshirt. */
const channel = (y: number) => abs(sin(((y - 0.93) / 0.074) * PI)) ** 0.55;
const under = makeTop({ off: 0.008, rx: add(RX, -0.012), rz: add(RZ, -0.01), hem: 1.0, creases: [], sleeve: { end: 0.487, r: [0, 0.066, 0.12, 0.062, 0.27, 0.054, 0.42, 0.046, 0.5, 0.036], bunch: [[0.27, 0.055, 0.03, 0.007], [0.44, 0.04, 0.024, 0.006]] } });
const underSleeves = (): Piece[] => [...topPieces(under, { cuff: 0.018, ribMat: MAT.sleeve, sleeveTris: 3600 }).slice(1), slim((x, y, z) => max(under.f(x, y, z), seamE(x, y) - 0.002, 0.12 - abs(x), 1.2 - y), 1.19, 1.5, 0.004, 900, MAT.sleeve, topW(1), 0.3, 0.2)];
{
  const t = makeTop({ nape: 0.75, off: 0.02, rx: add(RX, 0.02), rz: add(RZ, 0.022), hem: 0.93, thick: 0.016, fold: 0.5, creases: [], armhole: 0.024, neckR: 0.076, neckY: 1.425, disp: (x, y, z) => 0.021 * channel(y - 0.02 * abs(x)) * (1 + 0.12 * noise(x * 24, y * 8, z * 24)) - 0.012 + 0.002 * sin(Math.atan2(x, z) * 30 + noise(x * 9, y * 9, z * 9) * 4) * (1 - channel(y - 0.02 * abs(x))) });
  part('top-puffer', () => [...topPieces(t, { collar: false, tris: 8200 }), ...underSleeves(), slim((x, y, z) => { const b = 1.46 - 0.48 * (z + 0.02), h = y - b, r = hypot(x, (z + 0.01) * 0.86) - 0.086 - 0.12 * h; return smax(abs(r) - 0.006 - 0.0075 * abs(sin((h / 0.032) * PI)) ** 0.6, abs(h - 0.024) - 0.04, 0.008); }, 1.32, 1.56, 0.0034, 1800, MAT.top, bodyW, 0.16, 0.17), strip(t, 0.0085, 0.012, 0.935, 1.4, MAT.topRib, 500), teeth(t, 0.93, 1.41)], { cover: (x, y, z) => min(t.cover(x, y, z), under.cover(x, y, z)) });
}
/* Checked wool shirt: heavy, long, collared, with a laced placket. */
{
  const t = makeTop({ nape: 0.75, off: 0.021, rx: [0.74, 0.212, 0.9, 0.196, 1.05, 0.178, 1.2, 0.174, 1.36, 0.16], rz: [0.74, 0.158, 0.9, 0.148, 1.05, 0.135, 1.2, 0.13, 1.36, 0.108], hem: 0.77, hemDip: 0.03, thick: 0.007, fold: 1.5, neckR: 0.076, neckY: 1.42, creases: PULLS.map(c => ({ ...c, h: c.h * 1.3, w: c.w * 1.2 })), sleeve: { end: 0.47, r: [0, 0.081, 0.12, 0.076, 0.27, 0.069, 0.42, 0.06, 0.5, 0.054], bunch: [[0.27, 0.06, 0.036, 0.0085], [0.41, 0.045, 0.03, 0.007]] } });
  const flap: Sdf = (x, y, z) => { const X = abs(x), b = 1.478 - 0.5 * (z + 0.02), h = b - y, r = hypot(X, (z + 0.008) * 0.84) - 0.081 - 0.62 * max(0, h + 0.012), point = h - 0.03 - 0.03 * sstep(0.0, 0.08, z) * sstep(0.004, 0.05, X); return smax(smax(abs(r) - 0.0055, point, 0.006), max(-0.026 - h, z > 0 ? 0.008 + 0.35 * (h + 0.02) - X : -1), 0.005); };
  part('top-swanny', () => [...topPieces(t, { collar: false, cuff: 0.02, ribMat: MAT.top, tris: 6200, sleeveTris: 4600 }), slim(flap, 1.28, 1.52, 0.0032, 2000, MAT.top, bodyW, 0.16, 0.17), strip(t, 0.019, 0.0042, 1.19, 1.385, MAT.topRib, 600),
    { ...slim((x, y, z) => { if (z < 0) return 1; let d = 1; for (let i = 0; i < 4; i++) { const y0 = 1.225 + i * 0.04, s = i & 1 ? -1 : 1, F = t.f(x, y, z) - 0.0062; d = min(d, hypot(clamp(x, -0.014, 0.014) - x, y - y0 - x * 0.9 * s, F) - 0.0026, hypot(abs(x) - 0.014, y - y0, F + 0.001) - 0.0045); } return d * 0.7; }, 1.2, 1.4, 0.002, 800, MAT.string, topW(0.77), 0.03), minLod: 1 }], { cover: t.cover });
}
/* Hi-vis: mesh vest with two hoops and braces of reflective tape, over a grey long sleeve. */
{
  const t = makeTop({ off: 0.017, rx: add(RX, 0.02), rz: add(RZ, 0.016), hem: 0.86, thick: 0.004, fold: 1.3, armhole: 0.02, neckR: 0.09, neckY: 1.4, vee: 0.1 });
  const tape = (e: Sdf, y0: number, y1: number, hw: number): Piece => slim((x, y, z) => max(bandS(e(x, y, z), t.f(x, y, z) - 0.0008, hw, 0.0026, 0.0018), t.neckCut(x, y, z) * -1 - 0.0, t.armCut ? -t.armCut(x, y, z) : -1), y0, y1, 0.0036, 1300, MAT.reflect, topW(0.86), 0.34);
  part('top-hivis', () => [...topPieces(t, { ribMat: MAT.top2, bindArm: true, hemBand: 0.006, collar: 0.008 }), ...underSleeves(), tape((_x, y) => y - 1.0, 0.95, 1.05, 0.021), tape((x, y) => (y < 1.03 ? 1 : abs(x) - 0.092), 1.02, 1.5, 0.017), strip(t, 0.007, 0.003, 0.862, 1.29, MAT.top2)], { cover: (x, y, z) => min(t.cover(x, y, z), under.cover(x, y, z)) });
}
void torso; void arm; void lerp; void bump; void box; void bodySkin; void (0 as unknown as W);
