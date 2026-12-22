// Dave's cup and saucer. Each hangs on a spring slot that nothing else uses while tea is being taken.
import { part, box3 } from './parts.ts';
import { MAT } from '../../client/chars/rig.ts';
import { type P3, type Sdf, abs, clamp, hypot, max, min, smax, smin, torus } from './sdf.ts';
import { rigid } from './weights.ts';
import type { Piece } from './mesh.ts';
const pc = (sdf: Sdf, x: number, y0: number, y1: number, z0: number, z1: number, cell: number, tris: number, mat: Piece['mat'], bones: Piece['bones'], ao = 0.8, paint?: Piece['paint']): Piece => ({ sdf, ...box3(x, y0, y1, z0, z1), cell, tris, lod: [0.36, 0.13], mat, bones, ao, slack: 1.6, paint });
const O: P3 = [0, 1.37, 0.1];
const saucer: Sdf = (x, y, z) => { const r = hypot(x, z - O[2]), Y = y - O[1]; return smax(abs(Y - 0.0035 - 2.2 * max(0, r - 0.03) ** 2 * 3) - 0.0024, r - 0.068, 0.003); }, cup: Sdf = (x, y, z) => { const r = hypot(x, z - O[2]), Y = y - O[1] - 0.008, R = 0.022 + 0.022 * Math.sqrt(clamp(Y / 0.05)); const wall = smax(max(abs(r - R) - 0.0022, Y - 0.052), -Y, 0.002), base = max(r - 0.024, abs(Y - 0.001) - 0.003), h = max(torus(Y - 0.027, z - O[2], x - 0.052, 0.0135, 0.0032), 0.042 - x); return min(smin(wall, base, 0.004), h); };
part('prop-tea', () => [pc(saucer, 0.08, 1.36, 1.4, 0.02, 0.18, 0.0021, 1500, MAT.china, rigid('pend')), pc(cup, 0.08, 1.36, 1.44, 0.02, 0.18, 0.0021, 2200, MAT.china, rigid('strR')), pc((x, y, z) => max(hypot(x, z - O[2]) - 0.038, abs(y - O[1] - 0.046) - 0.0015), 0.05, 1.4, 1.425, 0.05, 0.15, 0.002, 200, MAT.tea, rigid('strR')), pc((x, y, z) => hypot(hypot(x, z - O[2]) - 0.0605, y - O[1] - 0.0125) - 0.0018, 0.08, 1.37, 1.4, 0.02, 0.18, 0.002, 500, MAT.top2, rigid('pend'), 0)]);
