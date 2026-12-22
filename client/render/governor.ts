// Decides how much picture this machine can afford. Pure, so it can be tested with made-up frame times.
import type { Quality } from '../../shared/types.ts';
import { ORDER } from './quality.ts';
export interface Verdict { scale?: number; quality?: Quality }
/** Resolution goes first because nobody notices a tenth of it; the preset goes when that is not enough. Never climbs a preset
 *  by itself: bouncing is worse than either. */
export class Governor {
  scale = 1; private ema = 0; private slow = 0; private fast = 0; private hold = 1.2; private ceil = 1; private since = 99;
  quality: Quality; auto: boolean; fps: number;
  constructor(quality: Quality, auto: boolean, fps = 60) { this.quality = quality; this.auto = auto; this.fps = fps; }
  reset(q: Quality) { this.quality = q; this.scale = this.ceil = 1; this.slow = this.fast = 0; this.ema = 0; this.hold = 1.2; this.since = 99; }
  /** Feed one frame time in seconds. The first second after a change is compile and upload time, so it does not count. */
  push(dt: number): Verdict | null {
    if (dt > .25 || dt <= 0) return null; if (this.hold > 0) { this.hold -= dt; return null; } const want = 1 / this.fps; this.since += dt;
    // One long frame is a hiccup, not a trend.
    const d = Math.min(dt, (this.ema || want) * 2.5); this.ema = (this.ema || want) + (d - (this.ema || want)) * .06; const r = this.ema / want;
    if (r > 1.15) { this.slow += dt; this.fast = 0; } else if (r < 1.06) { this.fast += dt; this.slow = Math.max(0, this.slow - dt * 2); } else { this.slow = Math.max(0, this.slow - dt); this.fast = 0; }
    // Hopeless is hopeless: far below the target, skip the slow walk down through resolutions.
    if (this.auto && r > 2.2 && this.quality !== 'low') return this.slow > 1 ? this.drop() : null;
    if (this.slow > .7 && this.scale > .62) { if (this.since < 8) this.ceil = Math.max(.6, this.scale - .1); this.scale = Math.max(.6, this.scale - (r > 1.5 ? .2 : .1)); this.settle(); return { scale: this.scale }; }
    if (this.slow > 2.5 && this.auto && this.quality !== 'low') return this.drop();
    // Creep back up, but a size that has already failed once stays off the table.
    if (this.fast > 5 && this.scale < this.ceil - .01) { this.scale = Math.min(this.ceil, this.scale + .1); this.settle(); this.since = 0; return { scale: this.scale }; }
    return null;
  }
  private settle() { this.slow = this.fast = 0; this.ema = 0; this.hold = .35; }
  private drop(): Verdict { this.reset(ORDER[Math.max(0, ORDER.indexOf(this.quality) - 1)]); return { quality: this.quality, scale: 1 }; }
}
