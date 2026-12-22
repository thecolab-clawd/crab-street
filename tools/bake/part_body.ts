import { part, box3 } from './parts.ts';
import { MAT } from '../../client/chars/rig.ts';
import { abs, bump, clamp, sstep } from './sdf.ts';
import * as H from './body.ts';
import { bodyW, headW } from './weights.ts';
import { headSkin } from './part_head.ts';

part('body', () => [{
  sdf: H.body, ...box3(0.74, -0.002, 1.478, -0.2, 0.2), cell: 0.002, tris: 11500, lod: [0.36, 0.12], mat: MAT.skin,
  // paint: y flush (knuckles, knees, elbows, toes)
  paint: (x0, y, z) => {
    const x = abs(x0); let f = 0;
    if (y < 0.6) f = 0.55 * bump(x, y, z, 0.107, 0.505, 0.06, 0.03, 0.035, 0.03) + (y < 0.05 ? 0.4 * sstep(0.12, 0.16, z) : 0);
    else if (x > 0.35) f = 0.5 * bump(x, y, z, 0.366, 1.196, -0.06, 0.02, 0.02, 0.02) + 0.45 * sstep(0.59, 0.66, x);
    return [0, clamp(f), 0];
  },
  detail: (x, y) => (y > 1.42 ? 1.4 : abs(x) > 0.5 ? 1.7 : 0.9),
  bones: headW, ao: 0.85, lean: false,
}, headSkin()]);
part('nails', () => [{ sdf: (x, y, z) => H.nails(abs(x), y, z), ...box3(0.74, 0.8, 1.05, -0.08, 0.1), cell: 0.0014, tris: 500, lod: [0.5, 0.5], minLod: 0, mat: MAT.nail, bones: bodyW, ao: 0 }]);
