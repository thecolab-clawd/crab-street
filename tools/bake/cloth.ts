// Measurements shared by everything worn: where a point lies on the arm, and bands laid on a surface.
import { abs, clamp, hypot, lerp, max, min } from './sdf.ts';
import { bodyW } from './weights.ts';

export const R2 = Math.SQRT1_2;
/** Arm coordinates: a = metres down the arm from the shoulder, u = across (down-inwards positive), w = forward. */
export const armA = (x: number, y: number) => ((abs(x) - 0.178) - (y - 1.372)) * R2;
export const armU = (x: number, y: number) => -((abs(x) - 0.178) + (y - 1.372)) * R2;
/** Piecewise-smooth profile lookup: [y, value, y, value ...] ascending in y. */
export const prof = (k: readonly number[], v: number) => { if (v <= k[0]) return k[1]; for (let i = 2; i < k.length; i += 2) if (v <= k[i]) { const t = (v - k[i - 2]) / (k[i] - k[i - 2]); return lerp(k[i - 1], k[i + 1], t * t * (3 - 2 * t)); } return k[k.length - 1]; };

/** Signed distance across the armhole seam, positive down the sleeve. */
export const seamE = (x: number, y: number) => { const u = armU(x, y); return armA(x, y) - 0.018 - 0.5 * max(0, u - 0.005) - 4 * max(0, u - 0.088); };
/** Rounded band in surface coordinates: e = signed distance from an edge, d = distance from the cloth. */
export const bandS = (e: number, d: number, hw: number, ht: number, r = 0.0028) => { const a = abs(e) - hw + r, b = abs(d) - ht + r; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r; };
/** Sleeves never follow the torso once clear of the armpit, however loose they are. */
export const sleeveW = (x: number, y: number, z: number) => { const a = armA(x, y), u = clamp(armU(x, y), -0.03, 0.022), X = 0.178 + (a - u) * R2, Y = 1.372 - (a + u) * R2; return bodyW(x < 0 ? -X : X, Y, clamp(z, -0.055, 0.03)); };
