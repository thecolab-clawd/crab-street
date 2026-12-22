// Face pieces: skin of the head, eyes, lids, lashes, brows, teeth.
import { part, box3 } from './parts.ts';
import { MAT, EYE, EYE_R, B } from '../../client/chars/rig.ts';
import { abs, bump, clamp, len, sstep, min, max, ellipsoid } from './sdf.ts';
import * as H from './body.ts';
import { headW, rigid, sided } from './weights.ts';
import type { Piece } from './mesh.ts';

const eyeL = { lo: [-0.1, 1.6, 0.03], hi: [0.1, 1.7, 0.125] } as const, M = H.MOUTH_Y;
/** The head is meshed on its own finer grid and overlaps the body by a finger's width at the neck, on exactly the same surface. */
export const headSkin = (): Piece => ({
  sdf: H.body, ...box3(0.14, 1.462, 1.82, -0.165, 0.155), cell: 0.0013, tris: 12500, lod: [0.42, 0.145],
  mat: (x, y, z) => (z > 0.03 && abs(y - M) < 0.025 && abs(x) < 0.031 && H.mouthCut(x, y, z) < 0.0006 && z < 0.1045 - 17 * x * x - 0.3 * abs(y - M) ? MAT.mouth : MAT.skin),
  // paint: x lips, y flush (cheeks, nose, ears, chin), z darkening in deep places
  paint: (x0, y, z) => {
    const x = abs(x0), f = 0.85 * bump(x, y, z, 0.056, 1.607, 0.078, 0.027, 0.022, 0.05) + 0.7 * bump(x, y, z, 0, 1.6135, 0.13, 0.02, 0.014, 0.02) + 0.85 * sstep(0.106, 0.12, x) * sstep(1.6, 1.62, y) + 0.25 * bump(x, y, z, 0, 1.545, 0.1, 0.02, 0.014, 0.03);
    const nostril = sstep(1.35, 0.7, len((x - 0.0074) / 0.0043, (y - 1.6) / 0.0042, (z - 0.115) / 0.0068)), hole = y > 1.6 && z > 0.05 ? sstep(0.0035, 0.0005, len(x - EYE[0], y - EYE[1], z - EYE[2]) - EYE_R) : 0, bowl = 0.6 * sstep(0.002, -0.004, ellipsoid(x, y, z, 0.108, 1.6475, 0.0, 0.007, 0.013, 0.01));
    return [z > 0.07 && y < 1.6 && y > 1.545 ? H.lipsMask(x, y, z) : 0, clamp(f), clamp(max(nostril, hole, bowl))];
  },
  detail: (x, y, z) => { const e = len(abs(x) - EYE[0], y - EYE[1], z - EYE[2]); return z > 0.03 && e < EYE_R + 0.013 ? 7 : z > 0.06 && abs(y - M) < 0.02 && abs(x) < 0.04 ? 7 : z > 0.085 && abs(x) < 0.03 && y > 1.59 && y < 1.635 ? 5 : abs(x) > 0.095 && abs(y - 1.65) < 0.045 && abs(z + 0.005) < 0.04 ? 3.4 : z > 0.03 ? 3 : 1.2; },
  bones: headW, ao: 0.8, lean: false,
});
part('eyes', () => [
  { sdf: H.eyeball, ...eyeL, cell: 0.0022, tris: 900, lod: [0.4, 0.16], mat: MAT.eye, bones: sided('eye'), ao: 0.5, occ: (x, y, z) => min(H.lidU(x, y, z), H.body(x, y, z)) },
  { sdf: H.lidU, ...eyeL, cell: 0.0011, tris: 1000, lod: [0.36, 0.15], mat: MAT.lid, bones: sided('lidU'), ao: 0.35, occ: H.body },
  { sdf: H.teeth, lo: [-0.032, 1.55, 0.055], hi: [0.032, 1.59, 0.115], cell: 0.0012, tris: 560, minLod: 1, mat: MAT.teeth, bones: (_x, y) => [[y > M - 0.0025 ? B.head : B.jaw, 1]], ao: 0.6, occ: H.head },
  { sdf: H.tongue, lo: [-0.03, 1.545, 0.045], hi: [0.03, 1.572, 0.105], cell: 0.002, tris: 260, minLod: 1, mat: MAT.mouth, paint: () => [1, 0, 0], bones: rigid('jaw'), ao: 0.5 },
]);
part('lash', () => [{ sdf: H.lashes, ...eyeL, cell: 0.0007, tris: 1000, lod: [0.45, 0.2], mat: MAT.black, bones: sided('lidU'), ao: 0 }]);
for (const k of ['natural', 'thick', 'thin', 'arched', 'flat', 'slit', 'bushy'])
  part('brow-' + k, () => [{ sdf: H.brow(k), lo: [-0.095, 1.655, 0.03], hi: [0.095, 1.735, 0.125], cell: 0.0012, tris: 760, lod: [0.4, 0.18], mat: MAT.brow, bones: headW, ao: 0.15, paint: (x) => [0, clamp((abs(x) - 0.012) / 0.066), 0] }]);
