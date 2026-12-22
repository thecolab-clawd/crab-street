// Which tick is it for me? The client runs ahead of the server by just enough that its inputs land in time.
// The server says how early each input arrived; subtracting that from the lead we had when we sent it gives the lead that
// would have been exactly enough. That number does not depend on our own steering, so there is no feedback loop to tune:
// take a high percentile of the last few seconds (this is the jitter buffer), add a little, and glide there.
import { TICK } from '../../shared/constants.ts';
const WINDOW = 3000, SPARE = 1.2, MAX_JITTER = 9, JUMP = 12;
export class TickClock {
  private lead = 0; private need = 0; private at = 0; private ready = false;
  private sent = new Float64Array(256); private sentTick = new Float64Array(256).fill(-1); private samples: { at: number; d: number }[] = []; private sorted = new Float64Array(512); private lookedAt = 0;
  /** First guess, from the tick on a snapshot that has just arrived and the measured round trip. */
  start(tick: number, rttMs: number, now: number) { this.samples.length = 0; this.need = this.lead = tick + rttMs * TICK / 1000 + 2 - now * TICK / 1000; this.at = now; this.ready = true; }
  get started() { return this.ready; }
  /** Fractional tick to be simulating now. */
  pos(now: number) { return now * TICK / 1000 + this.lead; }
  noteSent(tick: number) { this.sent[tick & 255] = this.lead; this.sentTick[tick & 255] = tick; }
  heard(tick: number, margin: number, now: number) {
    if (this.sentTick[tick & 255] !== tick) return;
    const s = this.samples; s.push({ at: now, d: this.sent[tick & 255] - margin }); while (s[0].at < now - WINDOW || s.length > 512) s.shift();
    if (now - this.lookedAt < 100 && s[s.length - 1].d <= this.need && s.length > 8) return; this.lookedAt = now; // ten times a second will do, unless something was late
    const d = this.sorted.subarray(0, s.length); for (let i = 0; i < s.length; i++) d[i] = s[i].d; d.sort(); const mid = d[d.length >> 1];
    // A stall is not jitter. Waiting out every half-second hiccup would mean living half a second in the future, so cap it.
    this.need = Math.min(d[Math.ceil((d.length - 1) * .95)], mid + MAX_JITTER) + SPARE;
  }
  /** Any snapshot proves the server is at least this far on. Needed because timing reports only come back for inputs we sent: after a first
      snapshot that was handled late, or a long stall, we would be behind the server, send nothing, and never hear how far behind. */
  atLeast(tick: number, rttMs: number, now: number) {
    const s = this.samples, min = tick + rttMs * TICK / 1000 + 1 - now * TICK / 1000; if (this.need < min && !(s.length && s[s.length - 1].at > now - 250)) this.need = min;
  }
  steer(now: number) {
    const dt = Math.min(100, Math.max(0, now - this.at)) * TICK / 1000, err = this.need - this.lead; this.at = now;
    if (err > JUMP) { this.lead = this.need; return; }
    // Too late costs lost inputs, so catch up quickly. Too early only costs a little prediction: ease back unnoticeably, never step backwards.
    const rate = err > .3 ? .02 + err * .02 : err < -JUMP ? -.2 : err < -1 ? -.02 : 0, d = rate * dt;
    this.lead += Math.abs(d) > Math.abs(err) ? err : d;
  }
}
