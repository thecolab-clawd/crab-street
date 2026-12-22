// Football kit: jerseys, shorts, long pants, socks and goalkeeper's gloves, draped on the reference body and carried to every other build at runtime.
import { part } from './parts.ts';
import { B, MAT } from '../../client/chars/rig.ts';
import { abs, max, min, sstep } from './sdf.ts';
import { bustField, field, legC, legField, legwear, shirt, skintight, type Ease, type Garment, type LegCut, type Legwear, type ShirtCut } from './tailor.ts';
import { edging, panel } from './garment.ts';
import { armCuff, foreS } from './part_gear2.ts';
import { cut, type Fn } from './sheet.ts';
import type { MeshPiece } from './mesh.ts';

const seams = (g: Garment): Fn => (x, y, z) => { const s = g.e.seam(x, y, z), side = y < 1.3 ? z - 0.022 : 0.06; return abs(s) < abs(side) || abs(x) < 0.1 ? (abs(x) < 0.1 ? 0.05 : s) : side; };
interface Trim { neck: number; cuff: number; hem: number; cuffRib?: boolean; tris?: number }
const shirtParts = (g: Garment, o: Trim): MeshPiece[] => { const e = g.e, lap = 0.008, th = 0.0024; return [
  panel(g, { keep: [(x, y, z) => e.neck(x, y, z) - o.neck + lap, (x, y, z) => e.sleeve(x, y, z) - o.cuff + lap, (x, y, z) => e.hem(x, y, z) - o.hem + lap], tuck: (x, y, z) => min(e.neck(x, y, z) - o.neck, e.sleeve(x, y, z) - o.cuff, e.hem(x, y, z) - o.hem) + lap, seam: seams(g), mat: (x, y, z) => (e.seam(x, y, z) > 0 && abs(x) > 0.1 ? MAT.sleeve : MAT.top), th, inside: (x, y) => (y > 1.38 && abs(x) < 0.17 ? 0.035 : abs(x) > 0.3 ? 0.05 : 0.05), tris: o.tris ?? 3300, lod: [0.36, 0.13] }),
  edging(g, e.neck, { w: o.neck, th: 0.0036, lift: 0.0016, mat: MAT.topRib, tris: 600, rows: 2, pitch: 0.0105, lod: [0.36, 0.14] }),
  edging(g, e.sleeve, { w: o.cuff, th: o.cuffRib ? 0.0045 : 0.0036, lift: 0.0012, mat: MAT.topRib, inner: MAT.inner, tris: 520, rows: 1 }),
  edging(g, e.hem, { w: o.hem, th: 0.0034, lift: 0.0008, mat: MAT.top, inner: MAT.inner, tris: 700, rows: 1, pitch: 0.0125 }) ]; };
const HIDE = { reach: 0.12, edge: 0.014, skip: [MAT.inner] };
const jersey = (name: string, c: ShirtCut, s: Ease, t: Trim, more: () => MeshPiece[] = () => []) => { const g = shirt(c, s); part('top-' + name, () => [...shirtParts(g, t), ...more()], { ray: bustField, hides: HIDE, meta: { hem: c.hem } }); };
const BOX = { half: [0.8, 0.196, 0.95, 0.194, 1.12, 0.178, 1.25, 0.187, 1.36, 0.19], deep: [0.8, 0.128, 0.95, 0.126, 1.12, 0.116, 1.25, 0.124, 1.36, 0.122] };
jersey('jersey', { ...BOX, off: 0.009, hem: 0.914, dip: 0.016, curve: 0.012, neck: { w: 0.082, f: 1.45, b: 1.514 }, sleeve: { end: 0.198, r: [0, 0.082, 0.09, 0.076, 0.2, 0.076], sag: [0, 0.002, 0.2, 0.01] } }, { along: 1.02, round: 1.02, sleeveAlong: 1.02, bend: 0.1 }, { neck: 0.016, cuff: 0.016, hem: 0.016 });
jersey('longsleeve', { ...BOX, off: 0.009, hem: 0.914, dip: 0.016, curve: 0.01, neck: { w: 0.082, f: 1.45, b: 1.514 }, sleeve: { end: 0.23, r: [0, 0.08, 0.1, 0.07, 0.24, 0.064] } }, { along: 1.02, round: 1.02, bend: 0.1 }, { neck: 0.018, cuff: 0.004, hem: 0.016 }, () => { const g = armCuff(-0.062, 0.262, (x, y, z) => 0.0062 - 0.004 * sstep(0.0, -0.05, foreS(x, y, z) * 0.2766)), end: Fn = (x, y, z) => 0.262 - foreS(x, y, z) * 0.2766; return [panel(g, { keep: [(x, y, z) => end(x, y, z) - 0.022], mat: MAT.sleeve, th: 0.002, tint: (x, y, z) => [1, sstep(0.1, 0.02, foreS(x, y, z))], inside: () => 0, tris: 1500 }), edging(g, end, { w: 0.026, th: 0.0036, lift: 0.0008, mat: MAT.topRib, inner: MAT.inner, tris: 420, rows: 1 })]; });

const side: Fn = (x, _y, z) => (abs(x) < 0.12 ? 0.05 : z - 0.026);
/** Seam distance for the stitching; and a flag on whatever a shirt hangs over, which is drawn a touch further away (VERT_UNDER in material.ts). */
const under = (x: number, y: number, z: number): [number, number] => [min(1, abs(side(x, y, z)) / 0.031), sstep(0.79, 0.86, y)];
const shorts = (name: string, c: LegCut, s: Ease, o: { hem: number; tris?: number; stripe?: number }) => { const g = legwear(c, s); part('bottom-' + name, () => pieces(g, o), { ray: legField, hides: { reach: 0.1, edge: 0.045, skip: [MAT.inner] }, meta: { end: c.end } }); };
const pieces = (g: Legwear, o: { hem: number; tris?: number; stripe?: number }): MeshPiece[] => { const { waist, end } = g.e, lap = 0.007, st: Fn = (x, y, z) => (abs(x) < 0.1 ? 0.05 : abs(z - legC(y)[1]) - (o.stripe ?? 0.016)); return [
  panel(g, { tint: under, keep: [(x, y, z) => waist(x, y, z) - 0.03 + lap, (x, y, z) => end(x, y, z) - o.hem + lap], tuck: (x, y, z) => min(waist(x, y, z) - 0.03, end(x, y, z) - o.hem) + lap, seam: side, lines: [st], mat: (x, y, z) => (st(x, y, z) < 0 ? MAT.bottomTrim : MAT.bottom), th: 0.0026, inside: (_x, y) => (y < 0.85 ? 0.07 : 0.004), tris: o.tris ?? 2900, lod: [0.36, 0.13] }),
  { ...edging(g, waist, { w: 0.03, th: 0.0036, lift: 0.0006, mat: MAT.bottomRib, tris: 700, rows: 1, pitch: 0.0125 }), tint: under }, edging(g, end, { w: o.hem, th: 0.0038, lift: 0.0008, mat: MAT.bottom, inner: MAT.inner, tris: 700, rows: 1 }) ]; };
shorts('shorts', { off: 0.011, r: [0.58, 0.112, 0.7, 0.108, 0.8, 0.104, 0.92, 0.095], end: 0.632, waist: 0.985 }, { round: 1.025, along: 1.015 }, { hem: 0.016 });
shorts('track', { off: 0.01, r: [0.07, 0.058, 0.2, 0.06, 0.4, 0.074, 0.55, 0.08, 0.7, 0.1, 0.92, 0.095], end: 0.095, waist: 0.985 }, { round: 1.015, along: 1.0, bend: 0.16 }, { hem: 0.014, tris: 4000, stripe: 0.01 });

/* Socks end inside the boot; nobody sees the toes. */
const sock = (name: string, top: number, welt: number, hoops?: (y: number) => boolean) => {
  const e: Fn = (_x, y, z) => top - 0.1 * (z - 0.01) - y, g = skintight([-0.3, 0.02, -0.1], [0.3, top + 0.05, 0.16], (_x, y) => 0.0038 + 0.0012 * sstep(0.14, 0.24, y), [e, (_x, y, z) => y - 0.055 + 0.1 * max(0, z - 0.06)], 0.008, 'trunk');
  part('sock-' + name, () => [panel(g, { keep: [(x, y, z) => e(x, y, z) - welt + 0.006], tuck: (x, y, z) => e(x, y, z) - welt + 0.006, mat: (_x, y) => (hoops?.(y) ? MAT.sock2 : MAT.sock), lines: hoops ? HOOPS.map((h): Fn => (_x, y) => y - h) : [], tris: 1800, th: 0.0028, lod: [0.36, 0.13] }), edging(g, e, { w: welt, th: 0.0044, lift: 0.0016, mat: MAT.sock2, tris: 620, rows: 2, pitch: 0.011 })], { ray: legField, hides: { reach: 0.03, edge: 0.012 } });
};
const HOOPS = [0.36, 0.378, 0.394, 0.412];
sock('knee', 0.466, 0.026); sock('hooped', 0.466, 0.024, y => (y > 0.36 && y < 0.378) || (y > 0.394 && y < 0.412)); sock('crew', 0.25, 0.026); sock('ankle', 0.135, 0.016);
void B; void field; void cut;
