// Where a shoe touches a ball. Each surface of this very shoe is measured once, so "inside of the foot on the ball" is true to the millimetre whatever they wear.
import type * as THREE from 'three';
import { B } from './rig.ts';
import { clamp } from './pose.ts';
import type { FootPose } from './feet.ts';

export type Surface = 'laces' | 'inside' | 'outside' | 'sole' | 'toe' | 'heel';
type P3 = [number, number, number];
/** Points on the shoe relative to the ball of the foot (toe joint), left foot, own metres: +x outwards, +z to the toe. */
export interface Shoe { at: Record<Surface, P3>; n: Record<Surface, P3>; sole: number; heel: number; toe: number }
const unit = (a: P3): P3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const N: Record<Surface, P3> = { laces: unit([0, 0.72, 0.7]), inside: unit([-1, 0.1, 0.1]), outside: unit([0.93, 0.18, 0.32]), sole: [0, -1, 0], toe: unit([0, 0.12, 1]), heel: unit([0, 0.1, -1]) };
const cache = new WeakMap<THREE.BufferGeometry, Shoe>();
export function measure(g: THREE.BufferGeometry, inv: THREE.Matrix4[]): Shoe {
  const hit = cache.get(g); if (hit) return hit; const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), f = B.footL, t = B.toeL, M = inv[t].elements /* from where it was modelled to the toe joint's own axes */, pts: P3[] = [];
  for (let v = 0; v < pos.count; v++) { let w = 0; for (let k = 0; k < 4; k++) { const b = si.getComponent(v, k); if (b === f || b === t) w += sw.getComponent(v, k); } if (w > 0.7) { const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v); pts.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]); } }
  const far = (q: P3[], n: P3) => q.reduce((m, p) => Math.max(m, p[0] * n[0] + p[1] * n[1] + p[2] * n[2]), -9), sole = pts.length ? -Math.min(...pts.map(p => p[1])) : 0.034, heel = -far(pts, [0, 0, -1]), toe = far(pts, [0, 0, 1]);
  // For each surface: a home point on the foot, moved out along the surface normal until it meets the leather near there.
  const put = (s: Surface, home: P3, r: number): P3 => { const n = N[s], near = pts.filter(p => { const d = [p[0] - home[0], p[1] - home[1], p[2] - home[2]], a = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; return Math.hypot(d[0] - a * n[0], d[1] - a * n[1], d[2] - a * n[2]) < r; }), d = near.length ? far(near, n) : 0.05, h = home[0] * n[0] + home[1] * n[1] + home[2] * n[2]; return [home[0] + n[0] * (d - h), home[1] + n[1] * (d - h), home[2] + n[2] * (d - h)]; };
  const out: Shoe = { n: N, sole, heel: -heel, toe, at: { laces: put('laces', [0, 0, -0.012], 0.035), inside: put('inside', [0, 0.012, -0.06], 0.035), outside: put('outside', [0, 0.004, -0.005], 0.035), sole: put('sole', [0, 0, 0.0], 0.04), toe: put('toe', [0, -0.004, 0], 0.03), heel: put('heel', [0, 0.012, -0.13], 0.035) } };
  cache.set(g, out); return out;
}
/** The foot pose that lays a surface against the ball. side 0 left, 1 right; r is the ball's radius in body units. The foot never goes through the floor for it. */
export function onBall(shoe: Shoe, side: number, s: Surface, x: number, y: number, z: number, r: number, pitch = 0, yaw = 0, roll = 0): FootPose {
  const m = side ? -1 : 1, cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw * m), sy = Math.sin(yaw * m), cr = Math.cos(roll * m), sr = Math.sin(roll * m);
  const rot = (a: P3): P3 => { const X = a[0] * m, x1 = X * cr - a[1] * sr, y1 = X * sr + a[1] * cr, y2 = y1 * cp - a[2] * sp, z2 = y1 * sp + a[2] * cp; return [x1 * cy + z2 * sy, y2, -x1 * sy + z2 * cy]; };
  const o = rot(shoe.at[s]), n = rot(shoe.n[s]); let fx = x - o[0] - n[0] * r, fy = y - o[1] - n[1] * r - shoe.sole, fz = z - o[2] - n[2] * r;
  if (fy < 0) { // too low: rest on the floor and close the gap sideways instead
    fy = 0; const dy = clamp(y - (shoe.sole + o[1] + fy), -r, r), d = Math.sqrt(Math.max(0, r * r - dy * dy)), l = Math.hypot(n[0], n[2]) || 1; fx = x - o[0] - (n[0] / l) * d; fz = z - o[2] - (n[2] / l) * d;
  }
  return { x: fx, y: fy + (pitch < 0 ? -Math.sin(-pitch) * shoe.heel : 0), z: fz, pitch, yaw, roll };
}
