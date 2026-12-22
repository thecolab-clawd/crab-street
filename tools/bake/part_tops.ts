// Everything worn on the top half, simple knits first. Jackets and layered things live in part_jackets.ts.
import { part } from './parts.ts';
import { MAT } from '../../client/chars/rig.ts';
import { abs, min, sstep } from './sdf.ts';
import { armA } from './cloth.ts';
import { edging, field, panel, top, type Garment, type TopCut, type TopSim } from './garment.ts';
import type { MeshPiece } from './mesh.ts';
import type { Fn } from './sheet.ts';

/** Shoulder seam splits body from sleeve; side seams run down from the armpit. */
export const clothMat = (g: Garment, body: number = MAT.top, sleeve: number = MAT.sleeve) => (x: number, y: number, z: number) => (g.c.sleeve && g.e.seam(x, y, z) > 0 && abs(x) > 0.1 ? sleeve : body);
export const seams = (g: Garment): Fn => (x, y, z) => { const s = g.c.sleeve ? g.e.seam(x, y, z) : 1, side = y < 1.24 ? z + 0.008 : 0.06; return abs(s) < abs(side) || abs(x) < 0.08 ? (abs(x) < 0.08 ? 0.05 : s) : side; };
interface Knit { neckRib: number; cuffRib?: number; hemRib?: number; cuffMat?: number; hemMat?: number; neckMat?: number; hem?: number; th?: number; tris?: number; mat?: (x: number, y: number, z: number, was: number) => number; lines?: Fn[] }
export function knitParts(g: Garment, o: Knit): MeshPiece[] {
  const e = g.e, th = o.th ?? 0.0026, cuff = o.cuffRib ?? o.hem ?? 0.017, foot = o.hemRib ?? o.hem ?? 0.017, sleeve = g.c.sleeve, long = !!sleeve && sleeve.end > 0.35, lap = 0.008;
  const out: MeshPiece[] = [panel(g, { keep: [(x, y, z) => e.neck(x, y, z) - o.neckRib + lap + (g.c.neck.vee && z > 0 && abs(x) < 0.03 ? 0.006 : 0), (x, y, z) => e.sleeve(x, y, z) - cuff + lap, (x, y, z) => e.hem(x, y, z) - foot + lap, ...(g.c.armhole ? [((x, y, z) => e.arm(x, y, z) - 0.011 + 0.005) as Fn] : [])],
    tuck: (x, y, z) => min(e.neck(x, y, z) - o.neckRib, e.sleeve(x, y, z) - cuff, e.hem(x, y, z) - foot) + lap, seam: seams(g), mat: o.mat ?? clothMat(g), lines: [(x, y, z) => (sleeve ? g.e.seam(x, y, z) : 1), ...(o.lines ?? [])], th, inside: (x, y) => (y > 1.3 && abs(x) < 0.16 ? 0.035 : long && abs(x) > 0.3 ? 0.01 : o.hemRib ? 0.02 : 0.06), tris: o.tris ?? (sleeve ? (long ? 7600 : 5400) : 4400) })];
  // Ribs sit proud of the cloth they are sewn to; a plain hem is the same cloth turned over once.
  out.push(edging(g, e.neck, { w: o.neckRib, th: 0.0044, lift: 0.002, mat: o.neckMat ?? MAT.topRib, tris: 1100, rows: 2, pitch: 0.0105 }));
  if (sleeve) out.push(edging(g, e.sleeve, { w: cuff, th: o.cuffRib ? 0.005 : th * 1.5, lift: o.cuffRib ? 0.0022 : 0.0008, mat: o.cuffRib ? o.cuffMat ?? MAT.topRib : MAT.sleeve, inner: o.cuffRib ? undefined : MAT.inner, tris: 1100, rows: 2 }));
  out.push(edging(g, e.hem, { w: foot, th: o.hemRib ? 0.0055 : th * 1.5, lift: o.hemRib ? 0.0026 : 0.0008, mat: o.hemRib ? o.hemMat ?? MAT.topRib : MAT.top, inner: o.hemRib ? undefined : MAT.inner, tris: 1500, rows: o.hemRib ? 3 : 2, pitch: 0.0125 }));
  if (g.c.armhole) out.push(edging(g, e.arm, { w: 0.011, th: 0.0036, lift: 0.0014, mat: MAT.topRib, tris: 1200, rows: 1 }));
  return out;
}
export const wear = (name: string, g: Garment, pieces: () => ReturnType<typeof knitParts>, more: Partial<Parameters<typeof part>[2]> = {}) => part('top-' + name, pieces, { cover: g.cover, ray: field, meta: { hem: g.c.hem }, ...more });
const knit = (name: string, c: TopCut, s: TopSim, o: Knit) => { const g = top(c, s); wear(name, g, () => knitParts(g, o)); return g; };

// Boxy: straight from the armpit down, so cloth hangs off the shoulders and chest and never re-draws the waist or hips.
export const BOX = (w: number, d: number, flare = 0): Pick<TopCut, 'half' | 'deep'> => ({ half: [0.75, w + flare, 1.0, w + flare * 0.5, 1.2, w, 1.33, w - 0.006], deep: [0.75, d + flare, 1.0, d + flare * 0.4, 1.2, d, 1.33, d - 0.012] });
const CREW = { w: 0.082, f: 1.392, b: 1.452 };

knit('tee', { ...BOX(0.178, 0.13, 0.004), off: 0.009, hem: 0.858, dip: 0.012, neck: CREW, sleeve: { end: 0.182, r: [0, 0.074, 0.1, 0.072, 0.2, 0.074], sag: [0, 0.004, 0.2, 0.012] }, seam: 0.004 }, { along: 1.02, round: 1.02, sleeveAlong: 1.03 }, { neckRib: 0.017 });
knit('oversize', { ...BOX(0.206, 0.15, 0.006), off: 0.014, hem: 0.79, dip: 0.012, neck: { w: 0.086, f: 1.392, b: 1.452 }, sleeve: { end: 0.24, r: [0, 0.088, 0.12, 0.09, 0.28, 0.096], sag: [0, 0.006, 0.28, 0.018] }, seam: 0.045 }, { along: 1.03, round: 1.02, sleeveAlong: 1.05, bend: 0.16 }, { neckRib: 0.024, hem: 0.022, th: 0.0032 });
knit('longsleeve', { ...BOX(0.172, 0.126, 0.002), off: 0.008, hem: 0.862, dip: 0.008, neck: CREW, sleeve: { end: 0.487, r: [0, 0.07, 0.1, 0.064, 0.26, 0.054, 0.42, 0.046, 0.455, 0.036, 0.5, 0.034] }, seam: 0.004 }, { along: 1.02, round: 1.01, sleeveAlong: 1.01, sleeveRound: 1.01, hold: (x, y) => { const a = armA(x, y); return a > 0.4 ? sstep(0.41, 0.455, a) : 0; } }, { neckRib: 0.019, cuffRib: 0.035 });
knit('jersey', { ...BOX(0.182, 0.132, 0.008), off: 0.009, hem: 0.845, dip: 0.018, curve: 0.01, neck: { w: 0.083, f: 1.396, b: 1.45, vee: 1.362 }, sleeve: { end: 0.198, r: [0, 0.077, 0.1, 0.076, 0.22, 0.082], sag: [0, 0.004, 0.22, 0.014] }, seam: 0.0 }, { along: 1.02, round: 1.03, sleeveAlong: 1.03, bend: 0.09 }, { neckRib: 0.016, cuffRib: 0.017 });
knit('singlet', { ...BOX(0.17, 0.126, 0.012), off: 0.006, hem: 0.835, dip: 0.012, curve: 0.012, neck: { w: 0.092, f: 1.342, b: 1.425 }, armhole: { x: 0.142, low: 1.2 } }, { along: 1.03, round: 1.03, bend: 0.09 }, { neckRib: 0.012 });

