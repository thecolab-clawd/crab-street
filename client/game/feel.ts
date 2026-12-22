// Time and touch: hit-stop, slow motion and rumble. Online the clock belongs to everybody, so there `scale` always stays 1.
import type { MatchState, SimEvent } from '../../shared/types.ts';
import type { InputManager } from '../input/types.ts';
import { TEAM_SIZE, teamOf } from '../../shared/constants.ts';
import { lerp, smooth } from './util.ts';

export class TimeFeel {
  private stop = 0; private slow = 1; private hold = 0; private ease = 0; private easeT = 0;
  constructor(private online: boolean) {}
  hit(secs: number) { this.stop = Math.max(this.stop, secs); }
  ramp(scale: number, hold: number, ease: number) { this.slow = scale; this.hold = hold; this.ease = this.easeT = ease; }
  /** Wall time in, speed of the world out. */
  update(dt: number): number {
    let s = 1; if (this.stop > 0) { this.stop -= dt; s = .04; } else if (this.hold > 0) { this.hold -= dt; s = this.slow; } else if (this.easeT > 0) { this.easeT -= dt; s = lerp(1, this.slow, smooth(this.easeT / this.ease)); }
    return this.online ? 1 : s;
  }
  reset() { this.stop = this.hold = this.easeT = 0; }
}
/** [strong, weak, ms] for whoever did it, and for whoever it was done to. */
const BUZZ: Partial<Record<SimEvent['k'], { p?: [number, number, number]; q?: [number, number, number] }>> = {
  shot: { p: [.35, .5, 90] }, super: { p: [1, .8, 260] }, tackle: { p: [.45, .5, 90], q: [.8, .4, 160] }, slide: { p: [.25, .3, 110] }, fall: { p: [.7, .3, 180] }, shove: { p: [.3, .4, 80], q: [.6, .3, 120] },
  nutmeg: { p: [.2, .8, 130], q: [.5, .1, 220] }, pickup: { p: [0, .6, 60] }, power: { p: [.2, .7, 110] }, touch: { p: [0, .12, 22] }, skill: { p: [0, .3, 45] }, combo: { p: [0, .35, 60] },
};
export function rumble(e: SimEvent, s: MatchState, input: InputManager, devices: ReadonlyMap<number, string>) {
  const send = (slot: number, r: [number, number, number], k = 1) => { const d = devices.get(slot); if (d) input.rumble(d, r[0] * k, r[1] * k, r[2]); };
  const body = (i: number) => s.controls.find(c => c.body === i)?.slot ?? -1;
  if (e.k === 'goal') { for (const c of s.controls) send(c.slot, teamOf(c.body) === e.id ? [1, 1, 420] : [.5, .1, 260]); return; }
  if (e.k === 'post') { for (const c of s.controls) send(c.slot, [.6, .2, 120]); return; }
  if (e.k === 'superReady') { for (const c of s.controls) if (((c.body / TEAM_SIZE) | 0) === e.id) send(c.slot, [.2, .6, 200]); return; }
  const b = BUZZ[e.k]; if (!b) return; if (b.p && e.p >= 0) { const k = body(e.p); if (k >= 0) send(k, b.p, e.k === 'shot' ? .6 + .6 * e.v : 1); } if (b.q && e.q >= 0) { const k = body(e.q); if (k >= 0) send(k, b.q); }
}
