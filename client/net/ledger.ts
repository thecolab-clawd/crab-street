// Events exactly once. Some are played the moment they are predicted, and then the server's copy must be swallowed; the rest wait for the server.
// Every snapshot rewrites the predicted future, so the same kick can be "predicted" many times and at slightly different ticks:
// each played event is remembered until the server confirms it or its time has clearly passed.
import type { EvKind, SimEvent } from '../../shared/types.ts';
/** The ball bouncing about is physics we already share. The ball is drawn in predicted time, so its sounds must be too. */
const BALL = new Set<EvKind>(['bounce', 'wall', 'cage', 'post']);
/** Things my own body does. Anything that depends on someone else's choices or changes the score waits: a goal that did not happen is worse than one 80 ms late. */
const MINE = new Set<EvKind>(['touch', 'pass', 'lob', 'shot', 'super', 'slide', 'tackle', 'skill', 'shove', 'emote', 'swap']);
const near = (k: EvKind) => (BALL.has(k) ? 10 : 20);
interface Played { k: EvKind; p: number; tick: number; live: boolean; }

export class Ledger {
  private played: Played[] = []; private serial = 0; out: SimEvent[] = [];
  ghosts = 0; early = 0; confirmed = 0;     // played but never confirmed; played by prediction; heard from the server
  /** Last event number heard; sent when resuming so the server carries on from there. */
  get seen() { return this.serial; }
  isPredicted(e: SimEvent, mine: (body: number) => boolean) { return BALL.has(e.k) || (MINE.has(e.k) && mine(e.p)); }
  private find(e: SimEvent, any: boolean): Played | undefined {
    let best: Played | undefined, d = near(e.k) + 1;
    for (const q of this.played) if (q.k === e.k && (BALL.has(e.k) || q.p === e.p) && (any || !q.live)) { const x = Math.abs(q.tick - e.tick); if (x < d) { d = x; best = q; } }
    return best;
  }
  /** A fresh re-simulation starts: nothing played so far is part of the new timeline until it turns up again. */
  rewind() { for (const q of this.played) q.live = false; }
  predict(e: SimEvent) {
    const q = this.find(e, false); if (q) { q.live = true; q.tick = e.tick; return; }
    this.played.push({ k: e.k, p: e.p, tick: e.tick, live: true }); this.early++; this.out.push({ ...e });
  }
  /** Events from the server up to snapshot tick `tick`. */
  confirm(first: number, list: SimEvent[], tick: number) {
    list.forEach((e, i) => {
      if (first + i <= this.serial) return; this.serial = first + i; this.confirmed++;
      const q = this.find(e, true); if (q) this.played.splice(this.played.indexOf(q), 1); else this.out.push(e);
    });
    this.played = this.played.filter(q => { const keep = q.tick + near(q.k) >= tick; if (!keep) this.ghosts++; return keep; });
    if (this.out.length > 600) this.out.splice(0, this.out.length - 600); // nobody is draining: a hidden tab
  }
  drain() { const o = this.out; this.out = []; return o; }
}
