// The whole effects list, with loudness matched so that `lvl` means what it says.
import { Biquad, Rng, db } from '../synth/dsp.ts';
import { AMB_SFX } from './ambience.ts'; import { BALL_SFX } from './ball.ts'; import { CROWD_SFX } from './crowd.ts'; import { SKILL_SFX } from './skills.ts'; import { UI_SFX } from './ui.ts';
import type { SfxTable } from './types.ts';
/** In the order they are needed: menus first, beds last. */
export const SFX: SfxTable = { ...UI_SFX, ...BALL_SFX, ...SKILL_SFX, ...CROWD_SFX, ...AMB_SFX };
/** Drop a tail nobody could hear, then fade the cut. */
function trim(ch: Float32Array[], sr: number, floor: number): Float32Array[] { let e = 0; for (const c of ch) for (let i = c.length - 1; i > e; i--) if (Math.abs(c[i]) > floor) { e = i; break; } const n = Math.min(ch[0].length, e + Math.round(0.01 * sr)), f = Math.min(n, Math.round(0.012 * sr)); return ch.map(c => { const y = c.slice(0, n); for (let i = 0; i < f; i++) y[n - 1 - i] *= i / f; return y; }); }
/** Loudest 100 ms after K-weighting, dB. */
export function loud(ch: Float32Array[], sr: number): number { const W = Math.round(0.1 * sr), p = new Float64Array(ch[0].length); for (const c of ch) { const y = c.slice(); new Biquad('hs', 1682, 4, 0.707, sr).run(y); new Biquad('hp', 38, 0, 0.5, sr).run(y); for (let i = 0; i < y.length; i++) p[i] += y[i] * y[i] * (ch.length === 1 ? 2 : 1); } let s = 0, m = 0; for (let i = 0; i < p.length; i++) { s += p[i]; if (i >= W) s -= p[i - W]; if (s > m) m = s; } return -0.691 + 10 * Math.log10(m / W + 1e-12); }
export function makeSfx(name: string, i: number, full: number, lite = false): { ch: Float32Array[]; sr: number } {
  const d = SFX[name]; let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0; const rate = full * (d.low ? (lite ? 1 / 3 : 3 / 8) : lite ? 1 / 2 : 2 / 3), out = d.mk(rate, new Rng((h >>> 0) % 99991 + i * 101), i), ch = Array.isArray(out) ? out : [out];
  let pk = 1e-6; for (const c of ch) for (let k = 0; k < c.length; k++) pk = Math.max(pk, Math.abs(c[k])); const g = Math.min(db(d.lvl - loud(ch, rate)), 0.95 / pk); for (const c of ch) for (let k = 0; k < c.length; k++) c[k] *= g; return { ch: d.loop ? ch : trim(ch, rate, Math.max(0.0004, pk * g * 0.004)), sr: rate };
}
