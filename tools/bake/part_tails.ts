// The tailcoat Dave used to keep goal in, recut for the new body: coat, waistcoat, shirt front and bow in one top.
import { box3, part } from './parts.ts';
import { B, MAT } from '../../client/chars/rig.ts';
import { abs, clamp, cos, lerp, max, min, PI, sin, smax, sstep, type Sdf } from './sdf.ts';
import { bustField, flesh, shirt, skintight } from './tailor.ts';
import { button, edging, panel, patch } from './garment.ts';
import { armCuff, foreS } from './part_gear2.ts';
import { grid, lined, mergeSolid, mirrorSheet, type Fn, type Sheet } from './sheet.ts';
import type { MeshPiece } from './mesh.ts';

const TRIM = { half: [0.88, 0.194, 0.98, 0.182, 1.1, 0.17, 1.25, 0.186, 1.36, 0.19], deep: [0.88, 0.128, 0.98, 0.12, 1.1, 0.112, 1.25, 0.122, 1.36, 0.122] };
const coat = shirt({ ...TRIM, off: 0.013, hem: 0.985, neck: { w: 0.084, f: 1.43, b: 1.505 }, sleeve: { end: 0.23, r: [0, 0.084, 0.1, 0.075, 0.24, 0.068] } }, { along: 1.005, round: 1.015, bend: 0.15 });
// Cut away in front: a hand's width at the waist, sweeping back to the tails.
const openW = (y: number) => 0.045 + 0.036 * sstep(1.12, 1.38, y) + 0.085 * sstep(1.1, 0.975, y) ** 1.6, open: Fn = (x, y, z) => (z < 0.01 ? 0.05 : abs(x) - openW(y));
const lapelW = (v: number) => lerp(0.012, 0.05, sstep(0, 0.78, v)) * lerp(1, 0.55, sstep(0.82, 1, v));
const lapels = [1, -1].map(s => patch(coat, (u, v) => { const y = lerp(1.1, 1.43, v); return [s * (openW(y) - 0.003 + u * lapelW(v)), y, 0.13]; }, { nu: 6, nv: 22, lift: (u, v) => 0.0025 + 0.006 * sin(PI * clamp(1 - u * 0.95)) * sstep(0, 0.25, v), th: 0.0036, mat: MAT.black, tris: 700 }));
/* The tails hang from the waist seam, clear of the seat, split down the middle. */
const seat = (x: number, y: number) => { let z = -0.26; for (let i = 0; i < 50; i++) { const d = flesh(x, y, z) - 0.024; if (d < 0.0004) break; z += d * 0.8; } return max(z, -0.21); };
const tail = (): Sheet => { const col = Array.from({ length: 13 }, (_, i) => [1.02, 0.99, 0.96, 0.93, 0.9].reduce((m, y) => min(m, seat((0.14 * i) / 12, y)), 0)); return grid(12, 26, (u, v) => { const t = 1 - v, w = lerp(0.146, 0.05, t ** 1.25), x = 0.003 + u * w, i = u * 12, k = Math.floor(min(11.999, i)), z = lerp(col[k], col[k + 1], i - k); return [x, lerp(1.03, 0.56, t), lerp(seat(min(x, 0.14), 1.02), z - 0.012 * t - 0.006 * sin(u * PI * 2) * t, sstep(0, 0.22, t))]; }); };
const facing = (s: Sheet): Sheet => { let nz = 0; const p = s.p; for (let t = 0; t < s.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => s.idx[t + k] * 3); nz += (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a]); } if (nz < 0) return s; const idx = s.idx.slice(); for (let t = 0; t < idx.length; t += 3) { idx[t + 1] = s.idx[t + 2]; idx[t + 2] = s.idx[t + 1]; } return { ...s, idx }; };
const tails: MeshPiece = { solid: () => { const s = facing(tail()); s.tag.fill(MAT.black); return mergeSolid(...[s, mirrorSheet(s)].map(q => lined(q, { th: 0.004, inside: () => 1, inner: MAT.black }))); }, tris: 1500, lod: [0.4, 0.15], tint: () => [1, 0], bones: (x, y) => { const k = sstep(1.0, 0.86, y); return [[B.hips, 1 - k], [x > 0 ? B.tailL : B.tailR, k]]; } };
/* Waistcoat and shirt front in one layer: white inside the vee, waistcoat outside it. */
const vee: Fn = (x, y) => abs(x) - max(0, (y - 1.2) * 0.34), front = skintight([-0.2, 0.93, -0.02], [0.2, 1.53, 0.26], (x, y) => 0.0085 + 0.006 * sstep(0.1, 0.0, abs(x)) * sstep(1.3, 1.05, y), [(_x, y) => y - 0.955, (_x, _y, z) => z - 0.012, (x, y) => 1.5 - y - 1.2 * max(0, abs(x) - 0.045), (x, y) => lerp(0.165, 0.088, sstep(1.22, 1.34, y)) - abs(x)], 0.009);
const NECK_Z = (() => { let z = 0.25; for (let i = 0; i < 60; i++) z -= flesh(0, 1.462, z) * 0.8; return z + 0.02; })();
const bow: Sdf = (x, y, z) => { const X = abs(x), Y = y - 1.462, Z = z - NECK_Z + 0.35 * X, h = lerp(0.006, 0.021, sstep(0.003, 0.046, X)); return min(smax(smax(abs(Y) - h, X - 0.048 - 0.003 * cos(Y * 90), 0.005), abs(Z) - 0.006 - 0.0026 * sin(X * 60), 0.004), Math.hypot(X, Y, Z) - 0.011) * 0.8; };
const cuff = armCuff(-0.062, 0.262, (x, y, z) => 0.0075 - 0.003 * sstep(0.0, -0.05, foreS(x, y, z) * 0.2766)), end: Fn = (x, y, z) => 0.262 - foreS(x, y, z) * 0.2766;
part('top-tails', () => [
  panel(coat, { keep: [open, (x, y, z) => coat.e.neck(x, y, z) - 0.001, (x, y, z) => coat.e.hem(x, y, z) - 0.001, (x, y, z) => coat.e.sleeve(x, y, z) - 0.002], mat: MAT.black, inner: MAT.black, th: 0.0032, inside: () => 0.03, tris: 3000, tint: () => [1, 0], lod: [0.36, 0.13] }),
  ...lapels, tails,
  panel(front, { mat: (x, y, z) => (vee(x, y, z) < 0 ? MAT.white : MAT.top2), lines: [vee], th: 0.002, inside: () => 0, tris: 1500, tint: () => [1, 0] }),
  button(front, [1.15, 1.105, 1.06, 1.015].map(y => [0, y, 0.15]), 0.0058, 0.0035, MAT.metal),
  panel(cuff, { keep: [(x, y, z) => end(x, y, z) - 0.012], mat: MAT.black, th: 0.0024, tint: (x, y, z) => [1, sstep(0.1, 0.02, foreS(x, y, z))], inside: () => 0, tris: 1300 }), edging(cuff, end, { w: 0.018, th: 0.0026, lift: 0.0002, mat: MAT.white, inner: MAT.white, tris: 360, rows: 1 }),
  { sdf: bow, ...box3(0.07, 1.42, 1.5, NECK_Z - 0.05, NECK_Z + 0.03), cell: 0.0024, tris: 500, lod: [0.4, 0.15], mat: MAT.black, bones: () => [[B.chest, 1]], ao: 0.8 },
], { ray: bustField, hides: { reach: 0.12, edge: 0.014, skip: [MAT.inner] } });
