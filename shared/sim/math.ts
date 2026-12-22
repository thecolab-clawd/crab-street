// Small deterministic helpers shared by the whole simulation.
import type { MatchState } from '../types.ts';
export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const hyp = (x: number, z: number) => Math.sqrt(x * x + z * z);
export const wrap = (a: number) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
export const angDiff = (a: number, b: number) => wrap(b - a);
export const turnTo = (a: number, b: number, max: number) => wrap(a + clamp(angDiff(a, b), -max, max));
export const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** mulberry32 step: [next state, value]. The state stays a uint32 so it survives the wire. */
export function rand(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Roughly normal, bounded to about +-2.4 so nobody ever hits a ball sideways by luck. */
export const gauss = (s: { rng: number }) => (rand(s) + rand(s) + rand(s) - 1.5) * 1.63;
/** Distance from point p to segment ab in the ground plane. */
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l > 1e-9 ? clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1) : 0;
  return hyp(px - ax - dx * t, pz - az - dz * t);
}
/** Stat 0..100 to -1..1 around an average 50. */
export const st = (v: number) => clamp((v - 50) / 50, -1, 1);
export const quant = (v: number) => Math.round(clamp(v, -1, 1) * 127) / 127;
export type S = MatchState;
