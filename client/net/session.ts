// The online MatchSession: prediction, reconciliation and smoothing. Knows nothing about lobbies; online.ts feeds it frames.
//
// Everybody is drawn in ONE time: the predicted present. The usual alternative, drawing other people a little in the past,
// works in shooters because you rarely touch each other. Here six people share one ball: if a defender were drawn 100 ms ago,
// you would dribble past someone who has already tackled you, and a loose ball would be in two places. So other bodies are run
// forward on their last known input. People change direction only a few times a second and momentum hides the rest; what is
// left is eased out as a visual offset, and it is largest where it matters least (someone turning far from the ball).
import type { LineupEntry, MatchConfig, MatchSession, MatchState, PlayerInput, SimEvent, ControllerDef } from '../../shared/types.ts';
import { BTN, Phase } from '../../shared/types.ts';
import { OUTFIELD, PLAYERS, TICK } from '../../shared/constants.ts';
import { cloneState, createMatch, lerpState, step } from '../../shared/net/sim.ts';
import { newFlat, quantise, quantiseInput, unflatten } from '../../shared/net/snapshot.ts';
import { copyState } from '../../shared/net/copy.ts';
import { decodeSnapshot, encodeInputs, INPUT_MAX } from '../../shared/net/protocol.ts';
import { Writer } from '../../shared/net/bytes.ts';
import { TickClock } from './clock.ts'; import { contested, Ledger } from './ledger.ts';

const AHEAD = 45;                      // furthest prediction, in ticks. Past this the network is gone and we hold still
const REDUNDANT = 2;                   // already-sent inputs repeated in each packet; covers a socket that dies mid-send
const SILENT = 2000;                   // ms without a snapshot before the player is told
const FACE = .06;                      // seconds for a wrong facing to fall to a third
const SNAP = { body: 5, ball: 7 };       // bigger than this is a new place, not an error: go there at once (kick-offs always do)
interface Off { x: number; y: number; z: number; f: number; }
const off = (): Off => ({ x: 0, y: 0, z: 0, f: 0 });
const turn = (a: number) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

/** The knobs worth arguing about, in one object so test/net-lab.ts can play the same matches with different ones. Chosen on 200 ms with jitter and stalls. */
export const FEEL = {
  settle: .01,        // a guess about somebody else's stick fades this much per tick
  autoAhead: 8,       // ticks past the last snapshot in which we still believe our own guesses about automatic switching
  contest: .6,        // share of the lead a contested event must stay true for before it is heard
  steady: .3,         // the same for one of my own dribble touches
  slide: .6, slideMin: 3, // corrections move things at most this fraction of their own speed plus this many m/s
  me: .07, other: .15, feet: .1, ball: .12, across: .16, // seconds for a correction to fall to a third; across = a loose ball, sideways
  delay: 4,           // most ticks of input delay, only on a slow line and only when the player has asked for it
};
export interface NetLink { send(b: Uint8Array): void; readonly buffered: number; readonly ping: number; now(): number; }
/** For the harness and a debug overlay. Corrections are metres between what was predicted for a tick and what it became. */
export interface NetStats { resims: number; resimTicks: number; resimMs: number; resimMsMax: number; ahead: number; fixMe: number[]; fixBall: number[]; fixOther: number[]; snaps: number; }

export class NetSession implements MatchSession {
  readonly online = true; config: MatchConfig; localSlots: number[]; status: MatchSession['status'] = 'live';
  readonly stats: NetStats = { resims: 0, resimTicks: 0, resimMs: 0, resimMsMax: 0, ahead: 0, fixMe: [], fixBall: [], fixOther: [], snaps: 0 };
  /** Draw a few ticks less far ahead when the line is slow. Everything others do is guessed over a shorter stretch, and one's own presses take that much longer to show. */
  delay = false;
  /** Set true to keep every correction size in stats; off in the real game. */
  measure = false;
  private base = newFlat(); private spare = newFlat(); private haveBase = false; private fresh = false; private covered = false;
  private conf: MatchState; private prev: MatchState; private cur: MatchState; private out: MatchState; private was = new Float64Array(PLAYERS * 4 + 3); private wasPhase = Phase.Intro; // where things were just before a correction
  private tick = -1;                   // tick of `cur`
  private inputs: PlayerInput[] = []; private inputTick = new Float64Array(256).fill(-1); private sentTo = -1; private asked = -1; // asked = newest tick the stick was read for
  private hold = 0;                    // ticks between a press and its effect here, see `delay`
  private human: (PlayerInput | undefined)[] = []; private clock = new TickClock(); private ledger = new Ledger(); private w = new Writer();
  private offs = Array.from({ length: PLAYERS }, off); private ballOff = off(); private heardAt: number; private alpha = 1; private lastNow: number;
  private crews: { tick: number; controllers: ControllerDef[]; lineup: Record<number, LineupEntry> }[] = [];

  private guess: PlayerInput[] = Array.from({ length: PLAYERS }, () => ({ mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 })); private bots: (PlayerInput | undefined)[] = [];
  private pred: MatchConfig;

  constructor(config: MatchConfig, slot: number, private link: NetLink) {
    this.config = config; this.pred = this.forPrediction(); this.localSlots = [slot]; this.heardAt = this.lastNow = link.now();
    this.conf = createMatch(config); this.prev = cloneState(this.conf); this.cur = cloneState(this.conf); this.out = cloneState(this.conf);
  }
  get ping() { return this.link.ping; }
  get seen() { return this.ledger.seen; }
  get events() { return this.ledger; }
  /** The newest state straight from the server. */
  get confirmed() { return this.conf; }

  /* ---------------------------------------------- from the network */
  /** Same match, new socket: the next snapshot is a full one. */
  rejoin(config: MatchConfig, slot: number) { Object.assign(this.config, config); this.pred = this.forPrediction(); this.localSlots = [slot]; this.crews.length = 0; this.haveBase = false; this.sentTo = -1; this.clock = new TickClock(); this.status = 'live'; this.heardAt = this.link.now(); }
  crew(c: { tick: number; controllers: ControllerDef[]; lineup: Record<number, LineupEntry> }) { this.crews.push(c); }
  /** Throws if the frame is damaged; the caller drops the connection and resumes. Decoding is all that happens here, so a burst after a stall costs one re-simulation, not twenty. */
  frame(b: Uint8Array) {
    const m = decodeSnapshot(b, this.haveBase ? this.base : null, this.spare), now = this.link.now(), t = this.base;
    this.base = this.spare; this.spare = t; this.haveBase = this.fresh = true; this.covered = m.covered; this.heardAt = now; this.stats.snaps++;
    while (this.crews.length && this.crews[0].tick <= m.tick) { const c = this.crews.shift()!; this.config.controllers = c.controllers; for (const i in c.lineup) this.config.lineup[i] = c.lineup[i]; this.pred = this.forPrediction(); }
    this.ledger.confirm(m.first, m.events, m.tick);
    const rtt = this.link.ping < 0 ? 100 : this.link.ping; if (!this.clock.started) this.clock.start(m.tick, rtt, now);
    if (m.timing) this.clock.heard(m.timing.tick, m.timing.margin, now); this.clock.atLeast(m.tick, rtt, now);
  }

  /* ---------------------------------------------- prediction */
  /** Our own copy of the rules, because prediction trusts automatic switching less than the server does. */
  private forPrediction(): MatchConfig { return { ...this.config, controllers: this.config.controllers.map(d => ({ ...d })) }; }
  /** What the others are probably doing with their sticks `k` ticks after the last snapshot: the same as then, a little less surely each tick.
      Buttons stay as they were, which presses nothing twice: a press is a change, and there is none until a snapshot brings it.
      (Carrying on a turn they were making was tried too: people turn in steps, not curves, and it made every number worse.) */
  private imagine(k: number) {
    const s = this.cur, w = (1 - FEEL.settle) ** k; for (const c of s.controls) if (!this.localSlots.includes(c.slot)) this.human[c.slot] = this.lean(c.body, w, c.prevButtons);
    for (let i = 0; i < OUTFIELD; i++) this.bots[i] = s.players[i].slot >= 0 ? undefined : this.lean(i, w, s.players[i].input.buttons);
  }
  private lean(i: number, w: number, buttons: number): PlayerInput { const n = this.conf.players[i].input, g = this.guess[i]; g.mx = n.mx * w; g.mz = n.mz * w; g.ax = n.ax; g.az = n.az; g.buttons = buttons; return g; }
  private mine = (body: number) => { for (const c of this.cur.controls) if (c.body === body) return c.slot === this.localSlots[0]; return false; };
  private advance() {
    const t = this.tick + 1, k = t - this.conf.tick; this.human.length = 0; this.imagine(k);
    // While a bot covers for us our own stick is not what drives the body, so extrapolate it like everyone else.
    if (!this.covered) for (const s of this.localSlots) if (this.inputTick[t & 255] === t) this.human[s] = this.inputs[t & 255];
    // Automatic switching follows the ball, and further ahead the ball is guesswork: believing it hands people a body and takes it back again.
    // Our own passes are not guesswork, and a press on the switch button never waits.
    for (const c of this.cur.controls) { const d = this.localSlots.includes(c.slot) && this.pred.controllers.find(q => q.slot === c.slot); if (d) d.autoSwitch = k <= FEEL.autoAhead || this.cur.ball.owner === c.body ? this.config.controllers.find(q => q.slot === c.slot)!.autoSwitch : 'off'; }
    const e = step(this.cur, this.pred, this.human, this.bots); quantise(this.cur); this.tick = t; return e;
  }
  private predictEvents(e: SimEvent[]) { for (const x of e) if (this.ledger.isPredicted(x, this.mine)) this.ledger.predict(x, Math.round((this.tick - this.conf.tick) * (contested(x) || (x.k === 'swap' && !(this.inputs[x.tick & 255]?.buttons & BTN.SWITCH)) ? FEEL.contest : x.k === 'touch' ? FEEL.steady : 0))); }
  private reconcile() {
    const t0 = performance.now(), to = this.tick, had = to >= 0; this.fresh = false;
    if (had) this.remember();
    unflatten(this.base, this.conf); copyState(this.conf, this.cur); this.tick = this.conf.tick; this.ledger.rewind();
    if (this.tick >= to) copyState(this.cur, this.prev);
    while (this.tick < to) { if (this.tick === to - 1) copyState(this.cur, this.prev); this.predictEvents(this.advance()); }
    if (had && this.tick === to) this.absorb(); else this.settle();
    const ms = performance.now() - t0, s = this.stats; s.resims++; s.resimTicks += Math.max(0, to - this.conf.tick); s.resimMs += ms; if (ms > s.resimMsMax) s.resimMsMax = ms;
  }
  private settle() { for (const o of this.offs) o.x = o.y = o.z = o.f = 0; const b = this.ballOff; b.x = b.y = b.z = b.f = 0; }
  private remember() { const w = this.was, s = this.cur, b = s.ball; let k = 0; for (let i = 0; i < PLAYERS; i++) { const p = s.players[i]; w[k++] = p.x; w[k++] = p.y; w[k++] = p.z; w[k++] = p.face; } w[k++] = b.x; w[k++] = b.y; w[k] = b.z; this.wasPhase = s.phase; }
  /** The present just changed under the player. Keep drawing things where they were and let the difference melt away. */
  private absorb() {
    const w = this.was, s = this.cur, reset = this.wasPhase !== s.phase && (s.phase === Phase.Kickoff || this.wasPhase === Phase.Kickoff);
    for (let i = 0; i < PLAYERS; i++) { const q = s.players[i], d = this.shift(this.offs[i], i * 4, q, reset, SNAP.body, turn(w[i * 4 + 3] - q.face)); if (this.measure) (this.mine(i) ? this.stats.fixMe : this.stats.fixOther).push(d); }
    const d = this.shift(this.ballOff, PLAYERS * 4, s.ball, reset, SNAP.ball, 0); if (this.measure) this.stats.fixBall.push(d);
  }
  private shift(o: Off, at: number, q: { x: number; y: number; z: number }, reset: boolean, far: number, df: number): number {
    const w = this.was, dx = w[at] - q.x, dy = w[at + 1] - q.y, dz = w[at + 2] - q.z; o.x += dx; o.y += dy; o.z += dz; o.f = turn(o.f + df);
    if (reset || o.x * o.x + o.y * o.y + o.z * o.z > far * far) o.x = o.y = o.z = o.f = 0; return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  /** Lets a correction melt away, but no faster than the thing plausibly moves. Along its own path it may hurry or dawdle, which nobody notices; sideways
      it would visibly slide, so a loose ball does that part more gently. It never teleports and never rolls backwards. */
  private glide(o: Off, along: number, across: number, vx: number, vz: number, dt: number, to: Off | null) {
    const v = Math.hypot(vx, vz), ux = v > .5 ? vx / v : 1, uz = v > .5 ? vz / v : 0, ex = (to ? to.x : 0) - o.x, ez = (to ? to.z : 0) - o.z, ea = ex * ux + ez * uz, ka = 1 - Math.exp(-dt / along), kc = 1 - Math.exp(-dt / across);
    let dx = ea * ux * ka + (ex - ea * ux) * kc, dz = ea * uz * ka + (ez - ea * uz) * kc; const most = (FEEL.slideMin + FEEL.slide * v) * dt, d = Math.hypot(dx, dz); if (d > most) { dx *= most / d; dz *= most / d; }
    o.x += dx; o.z += dz; o.y += ((to ? to.y : 0) - o.y) * ka;
  }
  private ease(dt: number) {
    const kf = Math.exp(-dt / FACE); for (let i = 0; i < PLAYERS; i++) { const o = this.offs[i], p = this.cur.players[i], t = this.mine(i) ? FEEL.me : FEEL.other; this.glide(o, t, t, p.vx, p.vz, dt, null); o.f *= kf; }
    // A carried ball has to sit at the carrier's drawn feet, so it settles onto their offset rather than onto zero.
    const b = this.cur.ball, held = b.owner >= 0; this.glide(this.ballOff, held ? FEEL.feet : FEEL.ball, held ? FEEL.feet : FEEL.across, b.vx, b.vz, dt, held ? this.offs[b.owner] : null);
  }
  update(_dt: number, inputFor: (slot: number) => PlayerInput) {
    const now = this.link.now(), dt = Math.min(.25, Math.max(0, now - this.lastNow) / 1000); this.lastNow = now;
    if (this.status === 'live' && now - this.heardAt > SILENT) this.status = 'reconnecting'; else if (this.status === 'reconnecting' && now - this.heardAt < 500) this.status = 'live';
    if (!this.haveBase && this.tick < 0) return;
    if (this.fresh) this.reconcile();
    this.ease(dt); if (!this.clock.started) return;
    this.clock.steer(now); const due = this.clock.pos(now), last = this.conf.tick + AHEAD, live = this.status !== 'ended' && this.status !== 'lost';
    const want = this.delay ? Math.max(0, Math.min(FEEL.delay, (this.link.ping - 110) / 25)) : 0, d = want - this.hold; this.hold += Math.max(-.02, Math.min(.02, d / 60)) * dt * TICK; // eased in: nobody should see time bend
    const pos = due - this.hold, to = Math.min(Math.floor(pos), last), read = Math.min(Math.floor(due), last); if (this.asked < this.tick) this.asked = this.tick;
    if (live) {
      while (this.asked < read) { const t = ++this.asked; this.inputs[t & 255] = quantiseInput(inputFor(this.localSlots[0])); this.inputTick[t & 255] = t; this.clock.noteSent(t); if (this.tick < to && this.tick < t) this.forward(); }
      while (this.tick < to) this.forward();
    }
    this.alpha = Math.max(0, Math.min(1, pos - this.tick)); this.stats.ahead = this.tick - this.conf.tick; this.ledger.release(this.tick); this.send();
  }
  private forward() { copyState(this.cur, this.prev); this.predictEvents(this.advance()); }
  private send() {
    if (this.asked <= this.sentTo || this.link.buffered > 4000) return; // a stalled socket: keep collecting, one packet will carry the lot
    const from = Math.max(this.sentTo < 0 ? this.asked : this.sentTo + 1 - REDUNDANT, this.asked - INPUT_MAX + 1), list: PlayerInput[] = [];
    for (let t = from; t <= this.asked; t++) if (this.inputTick[t & 255] === t) list.push(this.inputs[t & 255]); else list.length = 0;
    if (list.length) this.link.send(encodeInputs(this.w, this.asked, list)); this.sentTo = this.asked;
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
  /** Only stops playing it here. The room is left with OnlineClient.leave(): the results screen puts the match away and stays for a rematch. */
  leave() {}
}
export const TICK_MS = 1000 / TICK;
