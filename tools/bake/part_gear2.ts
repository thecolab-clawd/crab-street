// Hats, glasses, masks and chains were shaped on an older, bigger head. Here they are moved to the real one, then set to the same distance off the skin.
// Things for the wrist and the goalkeeper's gloves are cut from the real arm.
import './part_gear.ts';
import { PARTS, part } from './parts.ts';
import { moved, type V3 } from './refit.ts';
import { cranium, head } from './head.ts';
import { skinAt } from './groom.ts';
import { borrow, bust, field, flesh, skintight } from './tailor.ts';
import { edging, panel } from './garment.ts';
import { abs, max, min, sstep } from './sdf.ts';
import { MAT } from '../../client/chars/rig.ts';
import type { Fn } from './sheet.ts';

const push = (q: V3, by: (d: number) => number): V3 => { const s = skinAt(q); if (s.d > 0.06) return q; const d = (q[0] - s.p[0]) * s.n[0] + (q[1] - s.p[1]) * s.n[1] + (q[2] - s.p[2]) * s.n[2], k = by(d); return [q[0] + s.n[0] * k, q[1] + s.n[1] * k, q[2] + s.n[2] * k]; };
const hat = (p: V3): V3 => { const was = cranium(...p), k = sstep(0.036, 0.012, was) * sstep(1.63, 1.67, p[1]); return push([p[0] * 0.755, 1.6946 - 0.013 * sstep(1.83, 1.77, p[1]) + (p[1] - 1.646) * 0.752, 0.0525 + (p[2] + 0.016) * 0.838], d => (was * 0.8 + 0.003 - d) * k); };
const specs = (p: V3): V3 => push([p[0] * 0.745, 1.6946 + (p[1] - 1.646) * 0.8, 0.163 + (p[2] - 0.1215) * 1.05], d => max(0, 0.0022 - d));
const mask = (p: V3): V3 => { const was = head(...p), k = sstep(0.03, 0.012, was); return push([p[0] * 0.8, 1.6166 + (p[1] - 1.5715) * 1.047, 0.1796 + (p[2] - 0.134) * 0.86], d => (was - d) * k); };
const neck = (p: V3): V3 => { let [x, y, z]: V3 = [p[0] * 1.02, p[1] + 0.052, p[2] + 0.012]; for (let i = 0; i < 6; i++) { const d = bust(x, y, z) - 0.0135; if (d > 0) break; const e = 0.004, g: V3 = [bust(x + e, y, z) - bust(x - e, y, z), bust(x, y + e, z) - bust(x, y - e, z), bust(x, y, z + e) - bust(x, y, z - e)], l = Math.hypot(...g) || 1; x -= (g[0] / l) * d; y -= (g[1] / l) * d; z -= (g[2] / l) * d; } return [x, y, z]; };
for (const [name, def] of Object.entries(PARTS)) { const f = name.startsWith('hat-') ? hat : name.startsWith('glasses-') ? specs : name.startsWith('mask-') ? mask : name.startsWith('neck-') ? neck : null; if (f) part(name, moved(() => def.pieces().map(p => ('tris' in p ? { ...p, tris: p.tris * 0.7, lod: [0.3, 0.11] as [number, number] } : p)), f, null), {}); }

{ const mid: Fn = (_x, y, z) => y - 1.744 - 0.16 * (z - 0.05), w = 0.019, g = skintight([-0.13, 1.68, -0.1], [0.13, 1.8, 0.2], 0.0068, [(x, y, z) => w - abs(mid(x, y, z))], 0.0055, 'all'), stripe: Fn = (x, y, z) => 0.0042 - abs(mid(x, y, z)); part('hat-headband', () => [panel(g, { keep: [], lines: [stripe], mat: (x, y, z) => (stripe(x, y, z) > 0 ? MAT.hat2 : MAT.hat), th: 0.0042, inside: () => 0.01, tris: 900, lod: [0.6, 0.4] })], {}); }
/* ------------------------------------------------ on the forearm: s runs 0..1 from the elbow to the wrist */
const E: V3 = [0.388, 1.242, 0.018], W: V3 = [0.527, 1.109, 0.217], D: V3 = [W[0] - E[0], W[1] - E[1], W[2] - E[2]], L2 = D[0] ** 2 + D[1] ** 2 + D[2] ** 2, LEN = Math.sqrt(L2);
export const foreS: Fn = (x, y, z) => ((abs(x) - E[0]) * D[0] + (y - E[1]) * D[1] + (z - E[2]) * D[2]) / L2;
const LO: V3 = [-0.75, 0.84, -0.1], HI: V3 = [0.75, 1.5, 0.45], out: Fn = x => abs(x) - 0.3;
/** Cloth from s0 to s1 (metres past the elbow, negative is up the arm). */
export const armCuff = (s0: number, s1: number, off: number | Fn, cell = 0.006) => skintight(LO, HI, off, [(x, y, z) => foreS(x, y, z) * LEN - s0, (x, y, z) => s1 - foreS(x, y, z) * LEN, out], cell, 'all');
const ring = (name: string, s0: number, w: number, off: number, th: number, side: 0 | 1 | -1, mat: number = MAT.wrist) => { const g = armCuff(s0, s0 + w, off, 0.0045); part('wrist-' + name, () => [panel(g, { keep: side ? [x => x * side] : [], mat, th, tint: () => [1, 0], inside: () => 0.006, tris: 420 })], { ray: field }); };
ring('band', 0.2, 0.052, 0.0045, 0.005, 1); ring('bands', 0.2, 0.052, 0.0045, 0.005, 0); ring('tape', 0.232, 0.032, 0.002, 0.0018, -1); ring('beads', 0.252, 0.008, 0.003, 0.005, 1); ring('watch', 0.236, 0.02, 0.003, 0.0035, 1);

/* Goalkeeper's gloves: a second hand, a little fatter, with a long strapped cuff. */
{ const strap: Fn = (x, y, z) => min(foreS(x, y, z) * LEN - 0.222, 0.262 - foreS(x, y, z) * LEN), g = skintight(LO, HI, (x, y, z) => flesh(x, y, z) * 0 + 0.0065 + 0.004 * sstep(0.27, 0.23, foreS(x, y, z) * LEN), [(x, y, z) => foreS(x, y, z) * LEN - 0.2, out], 0.0055, 'all'), end: Fn = (x, y, z) => foreS(x, y, z) * LEN - 0.2;
  part('wrist-gloves', () => [panel(g, { keep: [end], lines: [strap], mat: (x, y, z) => (strap(x, y, z) > 0 ? MAT.top2 : MAT.glove), th: 0.002, tint: () => [1, 0], inside: (x, y, z) => (end(x, y, z) < 0.02 ? 1 : 0), tris: 3400 })], { ray: field, hides: { reach: 0.03, edge: 0.012 } }); void edging; void borrow; }
