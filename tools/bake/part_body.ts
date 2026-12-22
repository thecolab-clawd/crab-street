import { part, box3 } from './parts.ts';
import { MAT, EYE, EYE_R, B } from '../../client/chars/rig.ts';
import { abs, bump, clamp, len, sstep, min } from './sdf.ts';
import * as H from './body.ts';
import { bodyW, headW, rigid, sided } from './weights.ts';

const eyeL = { lo: [-0.09, 1.61, 0.04], hi: [0.09, 1.695, 0.125] } as const;
part('body', () => [{
  sdf: H.body, ...box3(0.74, -0.002, 1.82, -0.2, 0.2), cell: 0.002, tris: 22000, lod: [0.36, 0.12],
  mat: (x, y, z) => (H.mouthCut(x, y, z) < 0.0009 && z < 0.1005 + (y - 1.567) * 0 && z > 0.03 && abs(y - 1.567) < 0.02 ? MAT.mouth : MAT.skin),
  // paint: x lips, y flush (cheeks, nose, ears, knuckles, knees), z cavity darkening
  paint: (x0, y, z) => {
    const x = abs(x0); let f = 0;
    if (y > 1.5) f = 0.9 * bump(x, y, z, 0.058, 1.606, 0.08, 0.024, 0.02, 0.05) + 0.75 * bump(x, y, z, 0, 1.61, 0.132, 0.018, 0.013, 0.02) + 0.8 * sstep(0.108, 0.122, x) * sstep(1.6, 1.62, y);
    else if (y < 0.6) f = 0.55 * bump(x, y, z, 0.107, 0.505, 0.06, 0.03, 0.035, 0.03) + (y < 0.05 ? 0.4 * sstep(0.12, 0.16, z) : 0);
    else if (x > 0.35) f = 0.5 * bump(x, y, z, 0.366, 1.196, -0.06, 0.02, 0.02, 0.02) + 0.45 * sstep(0.59, 0.66, x);
    return [z > 0.07 && y < 1.6 && y > 1.53 ? H.lipsMask(x, y, z) : 0, clamp(f), y > 1.62 && z > 0.06 ? sstep(0.006, 0.0, len(x - EYE[0], y - EYE[1], z - EYE[2]) - EYE_R - 0.001) : 0];
  },
  detail: (x, y, z) => (len(abs(x) - EYE[0], y - EYE[1], z - EYE[2]) < 0.041 ? 9 : z > 0.06 && abs(y - 1.568) < 0.026 && abs(x) < 0.055 ? 8 : y > 1.5 ? (z > 0.03 ? 3.6 : abs(x) > 0.095 ? 2.4 : 1.4) : abs(x) > 0.5 ? 1.7 : 0.9),
  bones: headW, ao: 0.85, lean: false,
}]);
part('nails', () => [{ sdf: (x, y, z) => H.nails(abs(x), y, z), ...box3(0.74, 0.8, 1.05, -0.08, 0.1), cell: 0.0014, tris: 500, lod: [0.5, 0.5], minLod: 0, mat: MAT.nail, bones: bodyW, ao: 0 }]);
part('eyes', () => [
  { sdf: H.eyeball, ...eyeL, cell: 0.0022, tris: 700, lod: [0.4, 0.16], mat: MAT.eye, bones: sided('eye'), ao: 0.55, occ: (x, y, z) => min(H.lidU(x, y, z), H.body(x, y, z)) },
  { sdf: H.lidU, ...eyeL, cell: 0.0011, tris: 1100, lod: [0.35, 0.12], mat: MAT.lid, bones: sided('lidU'), ao: 0.5, occ: H.body },
  { sdf: H.lidD, ...eyeL, cell: 0.0011, tris: 800, lod: [0.35, 0.12], mat: MAT.lid, bones: sided('lidD'), ao: 0.5, occ: H.body },
  { sdf: (x, y, z) => H.teeth(x, y, z + 0.004), lo: [-0.03, 1.545, 0.055], hi: [0.03, 1.59, 0.115], cell: 0.0012, tris: 700, minLod: 1, mat: MAT.teeth, bones: (_x, y) => [[y > 1.566 ? B.head : B.jaw, 1]], ao: 0.8, occ: H.head },
  { sdf: H.tongue, lo: [-0.03, 1.54, 0.05], hi: [0.03, 1.565, 0.105], cell: 0.002, tris: 160, minLod: 1, mat: MAT.mouth, paint: () => [1, 0, 0], bones: rigid('jaw'), ao: 0.5 },
]);
part('lash', () => [{ sdf: H.lashes, ...eyeL, cell: 0.0009, tris: 700, lod: [0.4, 0.2], minLod: 1, mat: MAT.brow, bones: sided('lidU'), ao: 0 }]);
for (const k of ['natural', 'thick', 'thin', 'arched', 'flat', 'slit', 'bushy'])
  part('brow-' + k, () => [{ sdf: H.brow(k), lo: [-0.095, 1.665, 0.03], hi: [0.095, 1.72, 0.125], cell: 0.0012, tris: 900, lod: [0.35, 0.14], mat: MAT.brow, bones: sided('brow'), ao: 0.3 }]);
