// Small deterministic helpers shared by the whole simulation.
import type { MatchState } from '../types.ts';
export const TAU = Math.PI * 2;
/* Math.sin and friends may differ in the last bit from one browser to the next, and one bit is a different match a second later.
   + - * / and sqrt are exact everywhere, so everything here is built from those alone. Good to about 1e-10. */
const H = Math.PI / 2;
const sinP = (x: number) => { const q = x * x; return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q / 6227020800)))))); };
const cosP = (x: number) => { const q = x * x; return 1 + q * (-.5 + q * (1 / 24 + q * (-1 / 720 + q * (1 / 40320 + q * (-1 / 3628800 + q / 479001600))))); };
export function sin(x: number): number { const n = Math.round(x / H), r = x - n * H, k = n & 3; return k === 0 ? sinP(r) : k === 1 ? cosP(r) : k === 2 ? -sinP(r) : -cosP(r); }
export function cos(x: number): number { const n = Math.round(x / H), r = x - n * H, k = n & 3; return k === 0 ? cosP(r) : k === 1 ? -sinP(r) : k === 2 ? -cosP(r) : sinP(r); }
/** 0..1 only. Folded to a sixteenth of a turn, where the series dies quickly. */
function atanP(t: number): number { let b = 0; if (t > .41421356237309503) { t = (t - 1) / (t + 1); b = Math.PI / 4; } const q = t * t; return b + t * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q * (1 / 13 - q * (1 / 15 - q * (1 / 17 - q * (1 / 19 - q / 21)))))))))); }
export function atan2(y: number, x: number): number {
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y; if (ax === 0 && ay === 0) return 0;
  let a = ay <= ax ? atanP(ay / ax) : H - atanP(ax / ay); if (x < 0) a = Math.PI - a; return y < 0 ? -a : a;
}
export function exp(x: number): number { const n = Math.round(x / Math.LN2), r = x - n * Math.LN2; let v = 1; for (let k = 11; k > 0; k--) v = 1 + v * r / k; return n >= 0 ? v * ipow(2, n) : v / ipow(2, -n); }
export const tan = (x: number) => sin(x) / cos(x);
/** Whole powers. */
export function ipow(b: number, n: number): number { let v = 1; for (; n > 0; n >>= 1) { if (n & 1) v *= b; b *= b; } return v; }
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const hyp = (x: number, z: number) => Math.sqrt(x * x + z * z);
export const hyp3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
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
