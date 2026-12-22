// Two small governors: how fast we may talk to the game server, and how much video the line and the machine can stand.
import { ICE_BATCH, SIGNAL_MAX, type Candidate, type MyState, type SignalOut } from '../../shared/net/signal.ts';

/** Signalling shares a socket, and that socket's flood limit, with the match. This queue stays far inside it whatever happens. */
export class Outbox {
  private state: MyState | null = null; private queue: SignalOut[] = []; private level = 8; private at = 0;
  constructor(private send: (s: string) => void) {}
  /** Only the latest state matters. It goes ahead of everything else. */
  setState(s: MyState) { this.state = s; }
  /** False when it can never be sent. */
  push(m: SignalOut): boolean { if (JSON.stringify(m).length > SIGNAL_MAX || this.queue.length > 60) return false; this.queue.push(m); return true; }
  /** Candidates arrive in dribs and drabs: one waiting batch per connection soaks them up. */
  candidate(to: number, n: number, c: Candidate) {
    const q = this.queue.find((m): m is SignalOut & { k: 'ice' } => m.k === 'ice' && m.to === to && m.n === n && m.c.length < ICE_BATCH);
    if (q) q.c.push(c); else this.push({ t: 'rtc', k: 'ice', to, n, c: [c] });
  }
  drop(to: number) { this.queue = this.queue.filter(m => m.k === 'state' || m.to !== to); }
  clear() { this.queue = []; this.state = null; }
  get idle() { return !this.state && !this.queue.length; }
  pump(now: number) {
    this.level = Math.min(8, this.level + Math.max(0, now - this.at) / 1000 * 3); this.at = now;
    while (this.level >= 1) { const m = this.state ?? this.queue.shift(); if (!m) return; if (m === this.state) this.state = null; this.level--; this.send(JSON.stringify(m)); }
  }
}

/** Steps video down when things go badly and back up when they have been good for a while. 0 full, 1 small and slow, 2 none. */
export class Throttle {
  level: 0 | 1 | 2 = 0; private bad = 0; private good = 0; private patience = 5;
  /** One verdict every couple of seconds; undefined = cannot tell. Returns true when the level changed. */
  feed(ok: boolean | undefined): boolean {
    if (ok === undefined) return false;
    if (!ok) { this.good = 0; if (++this.bad < 2 || this.level === 2) return false; this.bad = 0; this.level++; this.patience = Math.min(40, this.patience * 1.6); return true; } // each relapse waits longer before trying again
    this.bad = 0; if (!this.level || ++this.good < this.patience) return false; this.good = 0; this.level--; return true;
  }
}
