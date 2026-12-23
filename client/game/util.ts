// Small maths shared by the runtime. Kept free of three so tests can import it.
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smoother = (t: number) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
/** Frame-rate independent approach: `rate` is roughly 1/time-constant. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
export const lerpAngle = (a: number, b: number, t: number) => a + wrap(b - a) * t;
/** Seeded, so captured clips come out the same every time. Visual use only. */
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Critically damped spring with velocity: no overshoot, no kinks when the target jumps. */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  to(target: number, time: number, dt: number) {
    const w = 2 / Math.max(1e-4, time), k = w * dt, e = 1 / (1 + k + .48 * k * k + .235 * k * k * k), d = this.x - target, tmp = (this.v + w * d) * dt;
    this.v = (this.v - w * tmp) * e; this.x = target + (d + tmp) * e; return this.x;
  }
  set(x: number) { this.x = x; this.v = 0; return x; }
}
/** For the podium and the results: a signature that ends on the floor, or hides the face, gives way to one you can photograph. */
const PRONE = new Set(['kneeslide', 'worm', 'backflip', 'sheepshear', 'aeroplane', 'crabwalk', 'bow', 'teatime']);
export const STANDING = ['fistpump', 'taunt', 'shrug'], standing = (c: string, i: number) => (PRONE.has(c) ? STANDING[i % 3] : c);
