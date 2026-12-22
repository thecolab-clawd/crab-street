// One human's input buffer. Inputs are addressed to a tick; the client keeps itself far enough ahead that they arrive
// just before they are needed (see client/net/clock.ts), so the adaptive "jitter buffer depth" is really the client's lead.
// This side stores what is early, papers over what is missing, and rescues presses that arrive too late.
import type { PlayerInput } from '../shared/types.ts';
import type { Timing } from '../shared/net/protocol.ts';
const SIZE = 64;                       // ticks of future input accepted
const HOLD = 30;                       // repeat the last input for this long, then let go of the stick
export const STALE = 90;               // with nothing for this long a bot plays the body until input returns
const RESCUE = 30;                     // a press later than this is no longer what the player wants
export class InputBuffer {
  private ring: (PlayerInput | null)[] = new Array(SIZE).fill(null); private tags = new Float64Array(SIZE).fill(-1);
  private last: PlayerInput = { mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 };
  private newest = -1; private heard: PlayerInput = this.last; private rescue = 0; // heard = newest input received
  private worst: Timing | null = null;
  lastTick: number;                    // last tick a real input was used for
  missed = 0; used = 0;                // totals, for tests and tuning
  activeAt: number;                    // tick of the last sign of a person
  constructor(tick: number) { this.lastTick = this.activeAt = tick; }
  /** `now` is the server's fractional tick. */
  push(newest: number, list: readonly PlayerInput[], tick: number, now: number) {
    if (newest > tick + SIZE - 1) return; // nonsense, or a clock that ran away: ignore, the client will correct itself
    for (let i = 0; i < list.length; i++) {
      const t = newest - list.length + 1 + i, inp = list[i]; if (t <= this.newest) continue; // redundant copy
      const h = this.heard; if (inp.buttons !== h.buttons || (inp.buttons && t % 60 === 0) || Math.abs(inp.mx - h.mx) + Math.abs(inp.mz - h.mz) > .05) this.activeAt = tick;
      if (t > tick) { this.ring[t % SIZE] = inp; this.tags[t % SIZE] = t; }
      else if (tick - t < RESCUE) this.rescue |= inp.buttons & ~h.buttons;
      this.heard = inp; this.newest = t;
      const margin = t - now; if (!this.worst || margin < this.worst.margin) this.worst = { tick: t, margin };
    }
  }
  /** The input for this tick. */
  take(tick: number): PlayerInput {
    const i = tick % SIZE; let inp = this.tags[i] === tick ? this.ring[i]! : null; this.used++;
    if (inp) this.lastTick = tick;
    else { this.missed++; inp = tick - this.lastTick > HOLD ? { mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 } : this.newest > this.lastTick ? this.heard : this.last; } // a late input still beats a stale one: it may say the button was let go
    if (this.rescue) { // one tick of the lost press, unless the button is down anyway
      const lost = this.rescue & ~this.last.buttons & ~inp.buttons; this.rescue &= this.last.buttons & ~inp.buttons; // still down from before the stall: let it up this tick, press it on the next
      if (lost) { const out = { ...inp, buttons: inp.buttons | lost }; this.last = out; return out; }
    }
    return this.last = inp;
  }
  silentFor(tick: number) { return tick - this.lastTick; }
  /** Worst timing since last asked. */
  timing(): Timing | null { const t = this.worst; this.worst = null; return t; }
}
