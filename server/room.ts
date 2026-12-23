// A room: its seats (six bodies, or two whole teams in a duel), a lobby, and at most one match. Seats belong to people; bots are simply whatever is empty.
// Time comes in through update(); nothing here owns a timer, so a removed room is just garbage.
import { randomBytes, randomInt } from 'node:crypto';
import type { ControllerDef, LineupEntry, MatchConfig, SimEvent, Team } from '../shared/types.ts';
import { Phase } from '../shared/types.ts';
import { TICK } from '../shared/constants.ts';
import { CLAIM_MS, CLOSE, FORMATS, LOAD_MS, REJOIN_MS, type ClientMsg, type FormatDef, type ServerMsg, type WireOptions, type WirePlayer, type WireRoom } from '../shared/net/protocol.ts';
import { makeConfig, SLOT_COLORS } from '../shared/net/sim.ts';
import { ROSTER } from '../shared/content/roster.ts';
import { Match, type Link } from './match.ts';
import { readOptions } from './validate.ts';
import { pickTeams } from './teams.ts';
import { leaveSignal } from './signal.ts';

/** What the room needs from a connection. */
export interface Peer extends Link { close(code: number, reason: string): void; readonly ping: number; }
export interface Member { id: number; token: string; me: WirePlayer; next: WirePlayer | null; seat: number; ready: boolean; /** Said so itself; a client that never mentions loading is never waited for. */ loading: boolean; /** Has finished once this match: saying it again must not replay the walk-on. */ loaded: boolean; peer: Peer | null; goneAt: number; actAt: number; chat: number; }
export type RoomPhase = WireRoom['phase'];
const COUNTDOWN = 3000, PUBLIC_WAIT = 12_000;       // quick match starts by itself; bots fill the gaps
const OVER_FOR = 5 * TICK;                          // full-time scenes before the results screen
const RESULTS_FOR = 60_000, LOBBY_IDLE = 10 * 60_000;
const MATCH_MAX = 25 * 60 * TICK;                   // nothing should get here; a match that does is stuck
const IDLE_KICK = 120 * TICK;                       // a bot has been covering since 25 s

export class Room {
  /** Match seeds. The measuring harness replaces it so two versions can play the same matches. */
  static dice = () => randomInt(1, 2 ** 31 - 1);
  phase: RoomPhase = 'lobby'; readonly seats: (Member | null)[]; private readonly fmt: FormatDef;
  match: Match | null = null; dead = false; locked = false; private hostId = 0; private nextId = 1; private startAt = 0; private autoAt = 0; private doneAt = 0; private forfeit: Team | null = null; private quitAt = 0; private beganAt = 0;
  private teams = pickTeams(); private dirty = true; private sentAt = 0; private pingsAt = 0; private slowAt = 0;
  constructor(readonly code: string, public options: WireOptions, private now: () => number, private onGone: (m: Member) => void, readonly quick = false, readonly owner = '') {
    this.fmt = FORMATS[options.format]; this.seats = new Array(this.fmt.seats).fill(null);
  }

  get members() { return this.seats.filter((m): m is Member => !!m); }
  get people() { return this.members.filter(m => m.peer).length; }
  get freeSeats() { return this.seats.filter(m => !m).length; }
  private get duel() { return this.options.format === 'duel'; }
  /** Somebody who dropped out of a quick duel before it began has nothing to come back to, so their seat is not held against the next arrival. */
  private get ghost() { return this.quick && this.duel && this.phase === 'lobby' ? this.members.find(m => !m.peer) : undefined; }
  /** Could quick match put one more person in here? */
  get open() { return !this.dead && !this.locked && this.options.open && this.people > 0 && (this.freeSeats > 0 || !!this.ghost); }
  /** One person in a quick duel with nobody to play. */
  get lonely() { return !this.dead && this.quick && this.duel && this.phase === 'lobby' && this.people === 1; }

  /* ---------------------------------------------- coming and going */
  /** Null when full. The seat is on the side with fewer people. */
  join(me: WirePlayer, peer: Peer): Member | null {
    if (!this.freeSeats && this.ghost) this.leave(this.ghost);
    const count = (t: number) => this.members.filter(m => this.fmt.team(m.seat) === t).length, side = count(1) < count(0) ? 1 : 0;
    const seat = this.seats.map((_, i) => i).filter(i => !this.seats[i]).sort((a, b) => +(this.fmt.team(a) !== side) - +(this.fmt.team(b) !== side) || a - b)[0];
    if (seat === undefined) return null;
    const m: Member = { id: this.nextId++, token: randomBytes(16).toString('base64url'), me, next: null, seat, ready: false, loading: false, loaded: false, peer, goneAt: 0, actAt: this.now(), chat: 0 };
    this.seats[seat] = m; if (!this.host) this.hostId = m.id;
    this.wake();
    this.enter(m); this.say({ t: 'came', name: me.name, team: this.fmt.team(seat) }, m); return m;
  }
  /** Quick match runs itself: full means go, and a crew does not wait long because bots are fine team-mates. A duel wants a person, so it waits. */
  private wake() {
    if (!this.quick || this.phase !== 'lobby') return;
    if (this.duel ? this.people === this.fmt.seats : !this.freeSeats) this.countdown(COUNTDOWN); else if (!this.autoAt && !this.duel) this.autoAt = this.now() + PUBLIC_WAIT;
  }
  private get host() { return this.members.find(m => m.id === this.hostId && m.peer); }
  private enter(m: Member, seen = -1) {
    this.to(m, { t: 'joined', id: m.id, token: m.token }); this.flush();
    if (this.match && this.phase === 'playing') {
      this.match.setCrew(this.defs(), seen < 0 ? { [this.fmt.body(m.seat)]: this.entry(m) } : {}); this.begin(m, seen);
    }
  }
  private begin(m: Member, seen: number) {
    const x = this.match!; this.to(m, { t: 'begin', config: x.config, tick: x.state.tick, slot: m.seat }); x.attach(m.seat, m.peer!, seen);
  }
  /** The socket went away. The seat is held; a bot is on the body before the next tick. */
  drop(m: Member, peer: Peer) {
    if (m.peer !== peer || this.seats[m.seat] !== m) return;
    m.peer = null; leaveSignal(this.members, m, this.now()); m.goneAt = this.now(); m.ready = false; this.quitAt = 0; this.unseat(m); this.pickHost(); this.dirty = true; this.checkVotes(); this.checkPair();
  }
  /** Back with the right token: same seat, same body. */
  resume(m: Member, peer: Peer, seen: number): boolean {
    if (this.seats[m.seat] !== m) return false;
    if (m.peer) { const old = m.peer; this.match?.detach(m.seat); m.peer = null; old.close(CLOSE.REPLACED, 'replaced'); }
    m.peer = peer; m.actAt = this.now(); if (!this.host) this.hostId = m.id;
    this.enter(m, seen); this.wake(); return true;
  }
  leave(m: Member) {
    if (this.seats[m.seat] !== m) return;
    const last = m.peer ? this.now() - CLAIM_MS : m.goneAt; this.seats[m.seat] = null; m.peer = null; leaveSignal(this.members, m, this.now()); if (this.phase === 'playing') this.quitAt = last; // walking out is not a bad connection: no waiting
    this.unseat(m); this.onGone(m); this.pickHost(); this.say({ t: 'went', name: m.me.name, team: this.fmt.team(m.seat) }); this.dirty = true;
    this.checkVotes(); this.checkPair();
  }
  /** A duel needs two: with one gone in the countdown it is back to the room to wait, never a match against a bot nobody asked for. */
  private checkPair() { if (this.duel && this.phase === 'starting' && this.people < this.fmt.seats) this.toLobby(); }
  /** Duel: seconds until the person still here may claim the win, or -1. */
  private claimIn(): number {
    if (!this.duel || this.phase !== 'playing' || !this.match || this.match.over || this.people !== 1) return -1;
    const gone = this.members.find(m => !m.peer)?.goneAt ?? this.quitAt; return gone ? Math.max(0, gone + CLAIM_MS - this.now()) / 1000 : -1; // 0: playing a bot by choice
  }
  private unseat(m: Member) { if (this.match) { this.match.detach(m.seat); if (this.phase === 'playing') this.match.setCrew(this.defs()); } }
  private pickHost() { if (!this.host) this.hostId = this.members.filter(m => m.peer).sort((a, b) => a.id - b.id)[0]?.id ?? 0; }
  private kick(m: Member, code: number, reason: string) { const p = m.peer; this.to(m, { t: 'error', error: 'kicked' }); this.leave(m); p?.close(code, reason); }

  /* ---------------------------------------------- messages */
  handle(m: Member, x: ClientMsg) {
    const now = this.now(), idle = this.phase === 'lobby' || this.phase === 'starting', host = m.id === this.hostId; m.actAt = now;
    switch (x.t) {
      case 'leave': return this.leave(m);
      case 'me': if (idle) m.me = x.me; else m.next = x.me; break; // mid-match changes wait for the next match
      case 'seat':
        if (!idle || this.seats[x.seat]) return;
        this.seats[m.seat] = null; this.seats[x.seat] = m; m.seat = x.seat; break;
      case 'ready':
        if (this.phase === 'results' && x.on && !m.ready) { m.ready = true; this.checkVotes(); break; } // came back after full time and sees the lobby: Ready means again
        if (!idle || m.ready === x.on) return; m.ready = x.on;
        if (!x.on && this.phase === 'starting' && !this.quick) this.cancel(); else if (x.on) this.checkReady(); break;
      case 'options': if (!host || this.phase !== 'lobby') return; this.options = readOptions(x.options, this.options); break;
      case 'start': if (!host || this.phase !== 'lobby') return; this.countdown(COUNTDOWN); break;
      case 'rematch': if (this.phase !== 'results' || m.ready) return; m.ready = true; this.checkVotes(); break;
      case 'lobby': if (!host || this.phase !== 'results') return; this.toLobby(); break;
      case 'loading': if (x.on && m.loaded) return; if (!x.on) m.loaded = true; m.loading = x.on; return; // nobody else's screen changes
      case 'claim': if (this.claimIn() !== 0) return; this.forfeit = this.fmt.team(m.seat); this.match!.concede(this.forfeit); break;
      case 'kick': { const who = this.members.find(o => o.id === x.id); if (!host || !idle || this.quick || !who || who === m) return; this.kick(who, CLOSE.KICKED, 'kicked'); break; }
      case 'lock': if (!host || this.quick) return; this.locked = x.on; break;
      case 'chat': { // three quick ones, then one every 1.5 s
        m.chat = Math.max(m.chat, now - 4500); if (m.chat > now - 1500) return; m.chat += 1500; // no state change: just pass it on
        return this.say({ t: 'chat', seat: m.seat, id: x.id });
      }
      default: return;
    }
    this.dirty = true;
  }
  private checkReady() { const p = this.members.filter(m => m.peer); if (this.phase === 'lobby' && p.length && p.every(m => m.ready)) this.countdown(COUNTDOWN); }
  /** During results `ready` means "again". More than half the people still here decides. A duel takes both: with the other one gone for good it is
      back to the room, to wait for somebody. */
  private checkVotes() {
    if (this.phase !== 'results') return; const p = this.members.filter(m => m.peer);
    if (this.duel && p.length < 2) { if (this.members.length < 2 && p.some(m => m.ready)) this.toLobby(); return; }
    if (p.length && p.filter(m => m.ready).length * 2 > p.length) this.countdown(COUNTDOWN);
  }
  private countdown(ms: number) { this.phase = 'starting'; this.startAt = this.now() + ms; this.match = null; this.dirty = true; }
  private cancel() { this.phase = 'lobby'; this.startAt = 0; this.dirty = true; }
  private toLobby() { this.phase = 'lobby'; this.match = null; this.autoAt = 0; this.freshen(); this.wake(); this.dirty = true; }
  private freshen() { for (const m of this.members) { m.ready = false; if (m.next) { m.me = m.next; m.next = null; } } }

  /* ---------------------------------------------- the match */
  private defs(): ControllerDef[] {
    const f = this.fmt; return this.members.filter(m => m.peer).map(m => ({ slot: m.seat, team: f.team(m.seat), scope: f.scope, body: f.body(m.seat), name: m.me.name, color: SLOT_COLORS[m.seat], autoSwitch: f.scope === 'team' ? m.me.autoSwitch ?? 'full' : 'off' }));
  }
  private entry(m: Member): LineupEntry { // stats come from our own table, whatever the client claims
    const r = ROSTER.find(q => q.id === m.me.characterId) ?? ROSTER[0];
    return { name: m.me.name, stats: r.stats, look: m.me.look, superId: m.me.superId, celebration: m.me.celebration };
  }
  private kickOff() {
    this.freshen(); this.forfeit = null; this.quitAt = 0; const { open: _open, format: _format, ...o } = this.options;
    const config: MatchConfig = makeConfig({ ...o, id: randomBytes(9).toString('base64url'), seed: Room.dice(), teams: this.teams, controllers: this.defs() });
    config.controllers = this.defs(); for (const m of this.members) config.lineup[this.fmt.body(m.seat)] = this.entry(m);
    this.beganAt = this.now(); for (const m of this.members) m.loading = m.loaded = false;
    this.match = new Match(config, this.now); this.match.onEvents = this.onEvents; this.phase = 'playing'; this.dirty = true; this.flush();
    for (const m of this.members) if (m.peer) this.begin(m, -1);
  }
  onEvents: ((e: SimEvent[]) => void) | null = null; // tests listen in
  /** One simulation tick. Rooms with nobody connected stand still until someone returns or the seats expire. */
  tick() {
    const x = this.match; if (!x || this.phase !== 'playing' || !this.people) return;
    // The clock is the server's, so a slow device would walk into a match already under way. Everybody stays at the top of the walk-on until it is there.
    if (this.now() - this.beganAt < LOAD_MS && this.members.some(m => m.peer && m.loading)) x.holdIntro();
    x.step();
    if ((x.over && x.state.phaseT > OVER_FOR) || x.state.tick > MATCH_MAX) { this.phase = 'results'; this.doneAt = this.now(); for (const m of this.members) m.ready = false; this.dirty = true; }
  }
  /** Housekeeping, called every loop pass. */
  update() {
    const now = this.now(); if (this.dirty && now - this.sentAt > 80) this.flush(); // coalesced: spamming look changes cannot multiply traffic
    if (this.phase === 'starting' && now >= this.startAt) this.kickOff();
    if (now - this.slowAt < 250) return; this.slowAt = now;
    if (this.phase === 'lobby' && this.autoAt && now >= this.autoAt && this.people) { this.autoAt = 0; this.countdown(COUNTDOWN); }
    for (const m of this.members) {
      if (!m.peer) { if (now - m.goneAt > REJOIN_MS) this.leave(m); }
      else if (this.phase === 'playing' && this.match && this.match.idleFor(m.seat) > IDLE_KICK) this.kick(m, CLOSE.IDLE, 'idle');
      else if (this.phase !== 'playing' && now - m.actAt > LOBBY_IDLE) this.kick(m, CLOSE.IDLE, 'idle');
    }
    if (this.phase === 'results' && now - this.doneAt > RESULTS_FOR) this.toLobby();
    if (now - this.pingsAt > 2000) { this.pingsAt = now; if (this.people) this.say({ t: 'pings', p: this.seats.map(m => (m?.peer ? m.peer.ping : -1)) }); }
    if (!this.members.length) this.dead = true;
  }
  /** Server going away, or the match blew up. */
  shut(code: number, reason: string) { for (const m of this.members) { m.peer?.close(code, reason); this.onGone(m); } this.seats.fill(null); this.match = null; this.dead = true; }
  /** A crash inside one match must not take the other rooms with it. */
  abort() { this.toLobby(); }

  /* ---------------------------------------------- output */
  private to(m: Member, x: ServerMsg) { m.peer?.send(JSON.stringify(x)); }
  private say(x: ServerMsg, except?: Member) { const s = JSON.stringify(x); for (const m of this.members) if (m !== except) m.peer?.send(s); }
  view(): WireRoom {
    const until = this.phase === 'starting' ? this.startAt : this.phase === 'lobby' && this.autoAt ? this.autoAt : 0;
    return {
      t: 'room', phase: this.phase, code: this.code, teams: this.teams, options: this.options, countdown: until ? Math.max(0, Math.round(until - this.now())) / 1000 : 0,
      locked: this.locked, quick: this.quick, claim: this.claimIn(), forfeit: this.forfeit,
      seats: this.seats.map(m => m && { ...m.me, id: m.id, ready: m.ready, host: m.id === this.hostId, connected: !!m.peer, ping: m.peer ? m.peer.ping : -1, color: SLOT_COLORS[m.seat] }),
    };
  }
  private flush() { this.dirty = false; this.sentAt = this.now(); this.say(this.view()); }
}
