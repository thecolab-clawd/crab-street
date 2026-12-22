// All rooms in this process: codes, quick match, resume tokens, and the one clock that drives every simulation.
import { randomInt } from 'node:crypto';
import { TICK } from '../shared/constants.ts';
import { CODE_ALPHABET, CODE_LEN, type Format, type WireOptions, type WirePlayer } from '../shared/net/protocol.ts';
import { Room, type Member, type Peer } from './room.ts';
import { defaultOptions } from './validate.ts';

export interface Seat { room: Room; member: Member; }
const CATCH_UP = 6; // ticks run back to back after a hiccup; beyond that the match slips instead of spiralling
export class Rooms {
  private byCode = new Map<string, Room>(); private byToken = new Map<string, Seat>();
  constructor(private max: number, private now: () => number, private log: (m: string) => void = () => {}) {}
  get size() { return this.byCode.size; }
  get tokens() { return this.byToken.size; }
  get people() { let n = 0; for (const r of this.byCode.values()) n += r.people; return n; }
  all() { return this.byCode.values(); }

  private code(): string { for (;;) { let c = ''; while (c.length < CODE_LEN) c += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]; if (!this.byCode.has(c)) return c; } }
  /** `owner` names whoever is making the room, or null when they have made enough. */
  create(me: WirePlayer, options: WireOptions, peer: Peer, owner: () => string | null = () => '', quick = false): Seat | null {
    const by = this.byCode.size < this.max ? owner() : null; if (by === null) return null;
    const room = new Room(this.code(), options, this.now, m => this.byToken.delete(m.token), quick, by); this.byCode.set(room.code, room);
    return this.enter(room, me, peer);
  }
  private enter(room: Room, me: WirePlayer, peer: Peer): Seat | null {
    const member = room.join(me, peer); if (!member) return null; const s = { room, member }; this.byToken.set(member.token, s); return s;
  }
  join(code: string, me: WirePlayer, peer: Peer): Seat | 'not-found' | 'full' { const r = this.byCode.get(code); return !r || r.dead ? 'not-found' : this.enter(r, me, peer) ?? 'full'; }
  /** People waiting first, then matches in progress with a bot to replace, fullest first; otherwise a new room. */
  quick(me: WirePlayer, peer: Peer, format: Format = 'crew', owner?: () => string | null): Seat | null {
    let best: Room | null = null, top = -1;
    for (const r of this.byCode.values()) {
      if (r.options.format !== format || !r.options.open || r.dead || !r.people || !r.freeSeats) continue;
      if (r.phase === 'playing' && (r.match!.over || format === 'duel')) continue; // nobody wants to inherit half a duel
      const score = (r.phase === 'playing' ? 0 : r.phase === 'results' ? 5 : 10) + r.people; if (score > top) { top = score; best = r; }
    }
    return best ? this.enter(best, me, peer) : this.create(me, defaultOptions(true, format), peer, owner, true);
  }
  resume(token: string, peer: Peer, seen: number): Seat | null { const s = this.byToken.get(token); return s && s.room.resume(s.member, peer, seen) ? s : null; }

  tick() { for (const r of this.byCode.values()) this.guard(r, () => r.tick()); }
  update() { for (const r of this.byCode.values()) { this.guard(r, () => r.update()); if (r.dead) this.byCode.delete(r.code); } }
  private guard(r: Room, f: () => void) { try { f(); } catch (e) { this.log(`match aborted: ${e instanceof Error ? e.stack : 'unknown error'}`); r.abort(); } }
  shut(code: number, reason: string) { for (const r of this.byCode.values()) r.shut(code, reason); this.byCode.clear(); }

  /** 60 Hz against the wall clock: each pass runs however many ticks are due, so timer jitter never accumulates. Returns stop(). */
  run(): () => void {
    let start = this.now(), done = 0, timer: NodeJS.Timeout; const ms = 1000 / TICK;
    const pass = () => {
      let due = Math.floor((this.now() - start) / ms) - done;
      if (due > CATCH_UP) { start += (due - CATCH_UP) * ms; due = CATCH_UP; }
      for (; due > 0; due--, done++) this.tick();
      this.update(); timer = setTimeout(pass, Math.max(1, start + (done + 1) * ms - this.now()));
    };
    pass(); return () => clearTimeout(timer);
  }
}
