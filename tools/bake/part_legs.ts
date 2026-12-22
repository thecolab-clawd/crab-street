import { part, box3 } from './parts.ts';
import { MAT } from '../../client/chars/rig.ts';
import { type Sdf, abs, clamp, hypot, max, min, noise, sin, sstep, exp, smax } from './sdf.ts';
import { bandS, bottomPieces, makeBottom, type Bottom, type LegSpec } from './cloth.ts';
import { foot, leg } from './body.ts';
import { smin } from './sdf.ts';
import { bodyW } from './weights.ts';
import type { Piece } from './mesh.ts';
const define = (n: string, s: LegSpec, o: Parameters<typeof bottomPieces>[1] = {}, extra: (b: Bottom) => Piece[] = () => [], more?: Sdf) => { const b = makeBottom(s); part('bottom-' + n, () => [...bottomPieces(b, o), ...extra(b)], { cover: more ? (x, y, z) => min(b.cover(x, y, z), more(x, y, z)) : b.cover }); return b; };
const pc = (sdf: Sdf, y0: number, y1: number, cell: number, tris: number, mat: number, x = 0.32): Piece => ({ sdf, ...box3(x, y0, y1, -0.24, 0.24), cell, tris, lod: [0.35, 0.12], mat, bones: bodyW, ao: 0.6, slack: 1.4 });
const sideStripe = (b: Bottom, hw: number, y0: number, y1: number, mat: number, at = -0.004): Piece => pc((x, y, z) => max(bandS(z - at, b.f(x, y, z) - 0.0006, hw, 0.0026, 0.0018), 0.12 - abs(x), y0 - y, y - y1), y0 - 0.01, y1 + 0.01, 0.0036, 900, mat);
const drawcord = (b: Bottom): Piece => ({ ...pc((x, y, z) => (z < 0 ? 1 : (min(hypot(abs(x) - 0.012 - 0.12 * max(0, b.s.waist - 0.015 - y), min(0, y - b.s.waist + 0.085) + max(0, y - b.s.waist + 0.018), b.f(x, y, z) - 0.005), hypot(abs(x) - 0.013, y - b.s.waist + 0.016, b.f(x, y, z) - 0.004) - 0.002) - 0.0034) * 0.8), b.s.waist - 0.11, b.s.waist, 0.0022, 400, MAT.string, 0.05), minLod: 0 });

define('shorts', { off: 0.013, r: [0.5, 0.108, 0.7, 0.102, 0.86, 0.089], end: 0.585, waist: 1.0, fold: 1.2 }, { hemBand: 0.007, hemMat: MAT.bottom }, b => [sideStripe(b, 0.011, 0.6, 0.97, MAT.bottomTrim), drawcord(b)]);
define('stubbies', { off: 0.01, r: [0.6, 0.1, 0.72, 0.1, 0.86, 0.089], end: 0.745, waist: 1.0 }, { hemBand: 0.012, hemMat: MAT.bottom, tris: 3600, band: 0.02 }, b => [pc((x, y, z) => (z > 0 ? 1 : bandS(max(abs(abs(x) - 0.066) - 0.036, abs(y - 0.905) - 0.04) + 0.02, b.f(x, y, z) - 0.0015, 0.02, 0.004)), 0.84, 0.97, 0.0032, 700, MAT.bottom, 0.14)]);
define('longshorts', { off: 0.018, r: [0.4, 0.106, 0.6, 0.108, 0.75, 0.108, 0.86, 0.091], end: 0.435, waist: 1.0, fold: 1.6, bunch: [[0.54, 0.05, 0.05, 0.005]] }, { hemBand: 0.009, hemMat: MAT.bottomTrim }, b => [sideStripe(b, 0.018, 0.45, 0.97, MAT.bottomTrim), drawcord(b)]);
const jog: LegSpec = { off: 0.013, r: [0.13, 0.05, 0.2, 0.064, 0.34, 0.071, 0.5, 0.074, 0.7, 0.094, 0.86, 0.091], end: 0.135, waist: 1.0, fold: 1.4, thick: 0.006, bunch: [[0.2, 0.05, 0.036, 0.009], [0.49, 0.05, 0.036, 0.0075], [0.33, 0.04, 0.05, 0.004]] };
define('joggers', jog, { hemBand: 0.024, tris: 6400 }, b => [drawcord(b)]);
const tucked = (n: string, s: LegSpec, o: Parameters<typeof bottomPieces>[1] = {}, extra?: (b: Bottom) => Piece[]) => define(n + '-tucked', { ...s, end: 0.33, r: [0.33, 0.058, 0.42, 0.078, 0.5, 0.078, 0.7, 0.096, 0.86, 0.091], bunch: [[0.41, 0.03, 0.03, 0.009], [0.5, 0.05, 0.036, 0.007]] }, o, extra);
tucked('joggers', jog);
const trk: LegSpec = { off: 0.012, r: [0.08, 0.068, 0.2, 0.07, 0.36, 0.071, 0.5, 0.074, 0.7, 0.094, 0.86, 0.091], end: 0.1, waist: 1.0, fold: 1.5, bunch: [[0.13, 0.05, 0.034, 0.0075], [0.49, 0.05, 0.036, 0.006]] };
define('track', trk, { tris: 6200 }, b => [sideStripe(b, 0.0055, 0.11, 0.98, MAT.bottomTrim, -0.014), sideStripe(b, 0.0055, 0.11, 0.98, MAT.bottomTrim, 0.007), drawcord(b)]); tucked('track', trk);
/* Denim: flat-felled seams, turn-ups, back pockets, belt loops. */
const jean: LegSpec = { off: 0.009, r: [0.1, 0.058, 0.2, 0.06, 0.4, 0.064, 0.5, 0.067, 0.7, 0.089, 0.86, 0.089], end: 0.125, waist: 1.0, fold: 1.3, thick: 0.006, bunch: [[0.175, 0.045, 0.026, 0.0065], [0.49, 0.045, 0.028, 0.0062]] };
const jeanBits = (b: Bottom): Piece[] => [pc((x, y, z) => (z > 0 ? 1 : bandS(max(abs(abs(x) - 0.066) - 0.036, abs(y - 0.9) - 0.042 + abs(abs(x) - 0.066) * 0.2) + 0.02, b.f(x, y, z) - 0.0015, 0.02, 0.0042)), 0.84, 0.97, 0.003, 800, MAT.bottom, 0.14), pc((x, y, z) => { const a = Math.atan2(x, z), n = PI5, q = abs(((((a / n) % 1) + 1.5) % 1) - 0.5) * n * 0.13; return max(bandS(q, b.f(x, y, z) - 0.005, 0.005, 0.004, 0.0025), abs(y - 0.985) - 0.021); }, 0.955, 1.012, 0.0028, 600, MAT.bottom, 0.22)];
const PI5 = (Math.PI * 2) / 6;
define('jeans', jean, { hemBand: 0.017, hemMat: MAT.bottomRib, tris: 6000, band: 0.019, bandMat: MAT.bottom }, jeanBits); tucked('jeans', jean, { band: 0.019, bandMat: MAT.bottom }, jeanBits);
/* Cargo: thigh pockets with flaps. */
const carg: LegSpec = { off: 0.015, r: [0.1, 0.066, 0.2, 0.074, 0.36, 0.078, 0.5, 0.081, 0.7, 0.1, 0.86, 0.094], end: 0.115, waist: 1.0, fold: 1.5, thick: 0.006, bunch: [[0.17, 0.05, 0.034, 0.0085], [0.49, 0.05, 0.036, 0.0075]] };
const pocket = (b: Bottom): Piece[] => [[0.655, 0.05, 0.047, 0.011], [0.7, 0.017, 0.051, 0.0155]].map(([y0, hy, hz, t]) => pc((x, y, z) => (abs(x) < 0.12 ? 1 : bandS(max(abs(z - 0.004) - hz, abs(y - y0) - hy) + 0.017, b.f(x, y, z) - 0.002, 0.017, t, 0.005)), y0 - hy - 0.02, y0 + hy + 0.02, 0.0034, 800, MAT.bottom));
define('cargo', carg, { hemBand: 0.012, hemMat: MAT.bottom, tris: 6000 }, pocket); tucked('cargo', carg, {}, pocket);
/* Leggings with shorts over the top. */
const legg = makeBottom({ off: 0.0036, r: [0.1, 0.001, 0.9, 0.001], end: 0.135, waist: 0.92, fold: 0.15, thick: 0.003, seat: 0.004 });
define('leggings', { off: 0.012, r: [0.55, 0.105, 0.72, 0.102, 0.86, 0.089], end: 0.665, waist: 1.0, fold: 1.1 }, { hemBand: 0.006, hemMat: MAT.bottomTrim, tris: 3600 }, b => [{ ...pc(smaxS(legg.shell, (_x, y) => y - 0.71), 0.12, 0.73, 0.004, 3200, MAT.legging, 0.26), lod: [0.4, 0.15] }, pc((x, y, z) => bandS(y - 0.145, legg.f(x, y, z), 0.01, 0.0032), 0.12, 0.17, 0.003, 400, MAT.legging, 0.24), drawcord(b)], legg.cover);
function smaxS(a: Sdf, b: Sdf): Sdf { return (x, y, z) => smax(a(x, y, z), b(x, y, z), 0.003); }

/* Socks */
const footLeg: Sdf = (x, y, z) => { const X = abs(x); let d = leg(X, y, z); if (y < 0.24) d = smin(d, foot(X, y, z), 0.02); return d; };
const sock = (n: string, top: number, off: number, disp: Sdf = () => 0, extra: (f: Sdf) => Piece[] = () => [], cuff = 0.012) => {
  const f: Sdf = (x, y, z) => footLeg(x, y, z) - off - disp(x, y, z);
  part('sock-' + n, () => [{ sdf: (x, y, z) => smax(f(x, y, z), y - top, 0.004), ...box3(0.24, -0.006, top + 0.012, -0.13, 0.2), cell: 0.0034, tris: top > 0.2 ? 3400 : 1900, mat: MAT.sock, bones: bodyW, ao: 0.7 }, pc((x, y, z) => bandS(y - top + cuff * 0.6, f(x, y, z), cuff, 0.0036), top - 0.05, top + 0.02, 0.003, 700, MAT.sock, 0.22), ...extra(f)], { cover: (x, y, z) => max(f(x, y, z), y - top + 0.018) });
};
const ringD = (y: number, at: number, h: number) => h * exp(-(((y - at) / 0.0075) ** 2));
sock('ankle', 0.142, 0.0058); sock('crew', 0.262, 0.0064, (x, y, z) => ringD(y, 0.15, 0.002) + ringD(y, 0.172, 0.0016) + 0.001 * noise(x * 20, y * 20, z * 20));
sock('knee', 0.452, 0.0062, (_x, y) => ringD(y, 0.15, 0.0018), () => [], 0.017);
sock('hooped', 0.452, 0.0062, (_x, y) => ringD(y, 0.15, 0.0018), f => [0.405, 0.372].map(h => pc((x, y, z) => bandS(y - h, f(x, y, z) - 0.0002, 0.009, 0.0022, 0.0016), h - 0.02, h + 0.02, 0.003, 500, MAT.sock2, 0.22)), 0.012);
sock('slouch', 0.262, 0.0066, (x, y, z) => { const a = Math.atan2(abs(x) - 0.115, z + 0.01); return sstep(0.1, 0.14, y) * (0.0125 * abs(sin((y / 0.034 + 0.35 * sin(a * 2 + (x > 0 ? 0 : 1.4)) + 0.2 * noise(x * 14, y * 14, z * 14)) * Math.PI)) ** 0.7 - 0.001); });
void clamp;
