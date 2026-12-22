// The online MatchSession: prediction, reconciliation and smoothing. Knows nothing about lobbies; online.ts feeds it frames.
//
// Everybody is drawn in ONE time: the predicted present. The usual alternative, drawing other people a little in the past,
// works in shooters because you rarely touch each other. Here six people share one ball: if a defender were drawn 100 ms ago,
// you would dribble past someone who has already tackled you, and a loose ball would be in two places. So other bodies are run
// forward on their last known input. People change direction only a few times a second and momentum hides the rest; what is
// left is eased out as a visual offset, and it is largest where it matters least (someone turning far from the ball).
import type { LineupEntry, MatchConfig, MatchSession, MatchState, PlayerInput, SimEvent, ControllerDef } from '../../shared/types.ts';
import { Phase } from '../../shared/types.ts';
import { PLAYERS, TICK } from '../../shared/constants.ts';
import { cloneState, createMatch, lerpState, step } from '../../shared/net/sim.ts';
import { newFlat, quantise, quantiseInput, unflatten } from '../../shared/net/snapshot.ts';
import { decodeSnapshot, encodeInputs, INPUT_MAX } from '../../shared/net/protocol.ts';
import { Writer } from '../../shared/net/bytes.ts';
import { TickClock } from './clock.ts'; import { Ledger } from './ledger.ts';

const AHEAD = 45;                      // furthest prediction, in ticks. Past this the network is gone and we hold still
const REDUNDANT = 2;                   // already-sent inputs repeated in each packet; covers a socket that dies mid-send
const SILENT = 2000;                   // ms without a snapshot before the player is told
const EASE = { me: .07, other: .11, ball: .06, face: .06 }; // seconds for an error to fall to a third
const SNAP = { body: 5, ball: 7 };       // bigger than this is a new place, not an error: go there at once (kick-offs always do)
const NONE: (PlayerInput | undefined)[] = [];
interface Off { x: number; y: number; z: number; f: number; }
const off = (): Off => ({ x: 0, y: 0, z: 0, f: 0 });
const turn = (a: number) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

export interface NetLink { send(b: Uint8Array): void; readonly buffered: number; readonly ping: number; now(): number; leave(): void; }
/** For the harness and a debug overlay. Corrections are metres between what was predicted for a tick and what it became. */
export interface NetStats { resims: number; resimTicks: number; resimMs: number; resimMsMax: number; ahead: number; fixMe: number[]; fixBall: number[]; fixOther: number[]; snaps: number; }

export class NetSession implements MatchSession {
  readonly online = true; config: MatchConfig; localSlots: number[]; status: MatchSession['status'] = 'live';
  readonly stats: NetStats = { resims: 0, resimTicks: 0, resimMs: 0, resimMsMax: 0, ahead: 0, fixMe: [], fixBall: [], fixOther: [], snaps: 0 };
  /** Set true to keep every correction size in stats; off in the real game. */
  measure = false;
  private base = newFlat(); private spare = newFlat(); private haveBase = false; private fresh = false; private covered = false;
  private conf: MatchState; private prev: MatchState; private cur: MatchState; private out: MatchState; private was: MatchState;
  private tick = -1;                   // tick of `cur`
  private inputs: PlayerInput[] = []; private inputTick = new Float64Array(256).fill(-1); private sentTo = -1;
  private human: (PlayerInput | undefined)[] = []; private clock = new TickClock(); private ledger = new Ledger(); private w = new Writer();
  private offs = Array.from({ length: PLAYERS }, off); private ballOff = off(); private heardAt: number; private alpha = 1; private lastNow: number;
  private crews: { tick: number; controllers: ControllerDef[]; lineup: Record<number, LineupEntry> }[] = [];

  constructor(config: MatchConfig, slot: number, private link: NetLink) {
    this.config = config; this.localSlots = [slot]; this.heardAt = this.lastNow = link.now();
    this.conf = createMatch(config); this.prev = cloneState(this.conf); this.cur = cloneState(this.conf); this.out = cloneState(this.conf); this.was = cloneState(this.conf);
  }
  get ping() { return this.link.ping; }
  get seen() { return this.ledger.seen; }
  get events() { return this.ledger; }
  /** The newest state straight from the server. */
  get confirmed() { return this.conf; }

  /* ---------------------------------------------- from the network */
  /** Same match, new socket: the next snapshot is a full one. */
  rejoin(config: MatchConfig, slot: number) { Object.assign(this.config, config); this.localSlots = [slot]; this.crews.length = 0; this.haveBase = false; this.sentTo = -1; this.clock = new TickClock(); this.status = 'live'; this.heardAt = this.link.now(); }
  crew(c: { tick: number; controllers: ControllerDef[]; lineup: Record<number, LineupEntry> }) { this.crews.push(c); }
  /** Throws if the frame is damaged; the caller drops the connection and resumes. Decoding is all that happens here, so a burst after a stall costs one re-simulation, not twenty. */
  frame(b: Uint8Array) {
    const m = decodeSnapshot(b, this.haveBase ? this.base : null, this.spare), now = this.link.now(), t = this.base;
    this.base = this.spare; this.spare = t; this.haveBase = this.fresh = true; this.covered = m.covered; this.heardAt = now; this.stats.snaps++;
    while (this.crews.length && this.crews[0].tick <= m.tick) { const c = this.crews.shift()!; this.config.controllers = c.controllers; for (const i in c.lineup) this.config.lineup[i] = c.lineup[i]; }
    this.ledger.confirm(m.first, m.events, m.tick);
    const rtt = this.link.ping < 0 ? 100 : this.link.ping; if (!this.clock.started) this.clock.start(m.tick, rtt, now);
    if (m.timing) this.clock.heard(m.timing.tick, m.timing.margin, now); this.clock.atLeast(m.tick, rtt, now);
  }

  /* ---------------------------------------------- prediction */
  private mine = (body: number) => this.cur.controls.some(c => c.body === body && this.localSlots.includes(c.slot));
  private advance() {
    const t = this.tick + 1; this.human.length = 0;
    // While a bot covers for us our own stick is not what drives the body, so extrapolate it like everyone else.
    if (!this.covered) for (const s of this.localSlots) if (this.inputTick[t & 255] === t) this.human[s] = this.inputs[t & 255];
    const e = step(this.cur, this.config, this.human, NONE); quantise(this.cur); this.tick = t; return e;
  }
  private predictEvents(e: SimEvent[]) { for (const x of e) if (this.ledger.isPredicted(x, this.mine)) this.ledger.predict(x); }
  private reconcile() {
    const t0 = performance.now(), to = this.tick, had = to >= 0; this.fresh = false;
    if (had) cloneState(this.cur, this.was);
    unflatten(this.base, this.conf); cloneState(this.conf, this.cur); this.tick = this.conf.tick; this.ledger.rewind();
    if (this.tick >= to) cloneState(this.cur, this.prev);
    while (this.tick < to) { if (this.tick === to - 1) cloneState(this.cur, this.prev); this.predictEvents(this.advance()); }
    if (had && this.tick === to) this.absorb(); else this.settle();
    const ms = performance.now() - t0, s = this.stats; s.resims++; s.resimTicks += Math.max(0, to - this.conf.tick); s.resimMs += ms; if (ms > s.resimMsMax) s.resimMsMax = ms;
  }
  private settle() { for (const o of [...this.offs, this.ballOff]) o.x = o.y = o.z = o.f = 0; }
  /** The present just changed under the player. Keep drawing things where they were and let the difference melt away. */
  private absorb() {
    const a = this.was, b = this.cur, reset = a.phase !== b.phase && (b.phase === Phase.Kickoff || a.phase === Phase.Kickoff);
    const add = (o: Off, p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }, far: number, df: number) => {
      const dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z; o.x += dx; o.y += dy; o.z += dz; o.f = turn(o.f + df);
      if (reset || Math.hypot(o.x, o.y, o.z) > far) o.x = o.y = o.z = o.f = 0; return Math.hypot(dx, dy, dz);
    };
    for (let i = 0; i < PLAYERS; i++) { const p = a.players[i], q = b.players[i], d = add(this.offs[i], p, q, SNAP.body, turn(p.face - q.face)); if (this.measure) (this.mine(i) ? this.stats.fixMe : this.stats.fixOther).push(d); }
    const d = add(this.ballOff, a.ball, b.ball, SNAP.ball, 0); if (this.measure) this.stats.fixBall.push(d);
  }
  private ease(dt: number) {
    const fade = (o: Off, k: number, kf: number, to?: Off) => { const tx = to ? to.x : 0, ty = to ? to.y : 0, tz = to ? to.z : 0; o.x = tx + (o.x - tx) * k; o.y = ty + (o.y - ty) * k; o.z = tz + (o.z - tz) * k; o.f *= kf; };
    const me = Math.exp(-dt / EASE.me), other = Math.exp(-dt / EASE.other), kf = Math.exp(-dt / EASE.face);
    for (let i = 0; i < PLAYERS; i++) fade(this.offs[i], this.mine(i) ? me : other, kf);
    // A carried ball has to sit at the carrier's drawn feet, so it settles onto their offset rather than onto zero.
    const own = this.cur.ball.owner; fade(this.ballOff, Math.exp(-dt / EASE.ball), 1, own >= 0 ? this.offs[own] : undefined);
  }
  update(_dt: number, inputFor: (slot: number) => PlayerInput) {
    const now = this.link.now(), dt = Math.min(.25, Math.max(0, now - this.lastNow) / 1000); this.lastNow = now;
    if (this.status === 'live' && now - this.heardAt > SILENT) this.status = 'reconnecting'; else if (this.status === 'reconnecting' && now - this.heardAt < 500) this.status = 'live';
    if (!this.haveBase && this.tick < 0) return;
    if (this.fresh) this.reconcile();
    this.ease(dt); if (!this.clock.started) return;
    this.clock.steer(now); const pos = this.clock.pos(now), to = Math.min(Math.floor(pos), this.conf.tick + AHEAD);
    if (this.status !== 'ended' && this.status !== 'lost') while (this.tick < to) {
      const t = this.tick + 1; this.inputs[t & 255] = quantiseInput(inputFor(this.localSlots[0])); this.inputTick[t & 255] = t; this.clock.noteSent(t);
      cloneState(this.cur, this.prev); this.predictEvents(this.advance());
    }
    this.alpha = Math.max(0, Math.min(1, pos - this.tick)); this.stats.ahead = this.tick - this.conf.tick; this.send();
  }
  private send() {
    if (this.tick <= this.sentTo || this.link.buffered > 4000) return; // a stalled socket: keep collecting, one packet will carry the lot
    const from = Math.max(this.sentTo < 0 ? this.tick : this.sentTo + 1 - REDUNDANT, this.tick - INPUT_MAX + 1), list: PlayerInput[] = [];
    for (let t = from; t <= this.tick; t++) if (this.inputTick[t & 255] === t) list.push(this.inputs[t & 255]); else list.length = 0;
    if (list.length) this.link.send(encodeInputs(this.w, this.tick, list)); this.sentTo = this.tick;
  }

  /* ---------------------------------------------- for the runtime */
  view(): MatchState {
    const o = lerpState(this.prev, this.cur, this.alpha, this.out), c = this.conf;
    for (let i = 0; i < PLAYERS; i++) { const p = o.players[i], d = this.offs[i]; p.x += d.x; p.y += d.y; p.z += d.z; p.face = turn(p.face + d.f); }
    o.ball.x += this.ballOff.x; o.ball.y += this.ballOff.y; o.ball.z += this.ballOff.z;
    // The scoreboard only ever shows what the server says. A predicted goal the keeper then saves must not flash up.
    o.score[0] = c.score[0]; o.score[1] = c.score[1]; o.heat[0] = c.heat[0]; o.heat[1] = c.heat[1]; o.golden = c.golden;
    if (o.phase >= Phase.Goal && c.phase < Phase.Goal) { o.phase = c.phase; o.phaseT = c.phaseT + this.tick - c.tick; o.clock = c.clock; }
    return o;
  }
  drain(): SimEvent[] { return this.ledger.drain(); }
  setSlotActive() {} setPaused() {}
  leave() { this.link.leave(); }
}
export const TICK_MS = 1000 / TICK;
