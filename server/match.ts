// One running match: the authoritative simulation, its bots, and the snapshot stream. Knows nothing about lobbies or sockets,
// and takes any ControllerDef (one locked body or a whole team), so the room decides who plays what.
import type { ControllerDef, LineupEntry, MatchConfig, MatchState, PlayerInput, SimEvent, Team } from '../shared/types.ts';
import { Act, Phase } from '../shared/types.ts';
import { PLAYERS, TICK, teamOf } from '../shared/constants.ts';
import { createBrain, createMatch, setControllers, step, think } from '../shared/net/sim.ts';
import { flatten, newFlat, quantise, quantiseInput, type Flat } from '../shared/net/snapshot.ts';
import { encodeSnapBody, encodeSnapEvents, encodeSnapHead, type ServerMsg } from '../shared/net/protocol.ts';
import { Writer } from '../shared/net/bytes.ts';
import { InputBuffer, STALE } from './inputs.ts';

export interface Link { send(data: Uint8Array | string): void; readonly buffered: number; }
interface Viewer { slot: number; link: Link; base: number; seen: number; }
const IDLE_TICKS = 25 * TICK;          // no sign of a person during play: a bot keeps the team going
const SLOW_BYTES = 24_000;             // unsent bytes at which a client stops getting snapshots until it drains
const REPLAY = 1.5 * TICK;             // events older than this are not worth hearing after a reconnect
const EVENT_KEEP = 512;

export class Match {
  readonly state: MatchState;
  private brains: ReturnType<typeof createBrain>[] = [];
  private bufs = new Map<number, InputBuffer>(); private viewers = new Map<number, Viewer>();
  private events: SimEvent[] = []; private serial = 0;          // serial of the newest event; numbering starts at 1
  private cur: Flat = newFlat(); private prev: Flat = newFlat(); private hasPrev = false;
  private w = new Writer(); private force = false; private stepAt = 0;
  private human: (PlayerInput | undefined)[] = []; private bots: (PlayerInput | undefined)[] = [];
  bytesSent = 0; skipped = 0; onEvents: ((e: SimEvent[]) => void) | null = null;

  constructor(readonly config: MatchConfig, private now: () => number) {
    this.state = createMatch(config); quantise(this.state);
    for (let i = 0; i < PLAYERS; i++) this.brains.push(createBrain(config, i));
    for (const d of config.controllers) this.bufs.set(d.slot, new InputBuffer(0));
    this.stepAt = now();
  }
  get over() { return this.state.phase === Phase.Over; }
  private get maxStep() { return this.viewers.size <= 2 ? 1 : 2; } // 60 Hz snapshots while the room is nearly empty, 30 Hz after

  /** Who plays changes now; viewers are told, and a snapshot follows this very tick. */
  setCrew(defs: ControllerDef[], lineup: Record<number, LineupEntry> = {}) {
    for (const i in lineup) this.config.lineup[i] = lineup[i];
    const before = new Set(this.config.controllers.map(d => d.slot));
    setControllers(this.state, this.config, defs); this.config.controllers = defs;
    for (const s of before) if (!defs.some(d => d.slot === s)) this.bufs.delete(s);
    for (const d of defs) if (!before.has(d.slot)) this.bufs.set(d.slot, new InputBuffer(this.state.tick));
    // Whoever stopped being human gets a bot with a clear head.
    for (let i = 0; i < PLAYERS; i++) if (!this.state.controls.some(c => c.body === i)) this.brains[i] = createBrain(this.config, i);
    quantise(this.state); this.force = true;
    this.tell({ t: 'crew', tick: this.state.tick, controllers: defs, lineup });
  }
  attach(slot: number, link: Link, seen = -1) {
    const v: Viewer = { slot, link, base: -1, seen: this.serial }; this.viewers.set(slot, v);
    if (seen >= 0 && seen <= this.serial) for (let i = this.events.length - 1; i >= 0; i--) { // rejoining: carry on from where they were
      const s = this.serial - (this.events.length - 1 - i); if (s <= seen || this.state.tick - this.events[i].tick > REPLAY) break; v.seen = s - 1;
    }
    this.force = true;
  }
  detach(slot: number) { this.viewers.delete(slot); }
  tell(m: ServerMsg) { const s = JSON.stringify(m); for (const v of this.viewers.values()) v.link.send(s); }
  /** Fractional tick: how far into the current one we are. */
  clock(now = this.now()) { return this.state.tick + Math.min(1, Math.max(0, now - this.stepAt) * TICK / 1000); }
  input(slot: number, newest: number, list: PlayerInput[]) { this.bufs.get(slot)?.push(newest, list, this.state.tick, this.clock()); }
  /** Ends the match now with a winner, whatever the score: the other side has gone. */
  concede(winner: Team) {
    const s = this.state; if (this.over) return; s.phase = Phase.Over; s.phaseT = 0; s.ball.owner = -1;
    s.players.forEach((p, i) => { p.act = teamOf(i) === winner ? Act.Celebrate : Act.Dejected; p.actT = p.actDur = p.charge = p.chargeBtn = p.buf = p.bufT = 0; p.skill = -1; });
    const at = { tick: s.tick, p: -1, q: -1, x: s.ball.x, y: s.ball.y, z: s.ball.z, v: 1 }, ev: SimEvent[] = [{ k: 'over', ...at, id: winner }, { k: 'whistle', ...at, id: -1 }];
    this.events.push(...ev); this.serial += ev.length; this.onEvents?.(ev); this.force = true;
  }
  buffer(slot: number) { return this.bufs.get(slot); }
  /** Ticks since this person last did anything. Only play counts: nobody has to wiggle a stick at a goal celebration. */
  idleFor(slot: number) { const b = this.bufs.get(slot); return b ? this.state.tick - b.activeAt : 0; }
  private covered(b: InputBuffer) { return b.silentFor(this.state.tick) > STALE || this.state.tick - b.activeAt > IDLE_TICKS; }

  /** Keep the walk-on at its first frame. Ticks and snapshots carry on, so nobody's connection notices. */
  holdIntro() { if (this.state.phase === Phase.Intro) this.state.phaseT = 0; }
  step() {
    const s = this.state, c = this.config, next = s.tick + 1; this.stepAt = this.now();
    this.human.length = 0; for (let i = 0; i < PLAYERS; i++) this.bots[i] = undefined;
    if (s.phase !== Phase.Play) for (const b of this.bufs.values()) if (b.silentFor(s.tick) < STALE) b.activeAt++;
    for (const k of s.controls) {
      const b = this.bufs.get(k.slot); if (!b) continue;
      const inp = b.take(next);
      // An idle human keeps the slot (marker and all) but a bot supplies the input, until the stick moves again.
      this.human[k.slot] = this.covered(b) ? quantiseInput(think(s, c, k.body, this.brains[k.body])) : inp;
    }
    for (let i = 0; i < PLAYERS; i++) if (s.players[i].slot < 0) this.bots[i] = quantiseInput(think(s, c, i, this.brains[i]));
    const ev = step(s, c, this.human, this.bots); quantise(s);
    for (const e of ev) this.events.push(e);
    this.serial += ev.length; if (this.events.length > EVENT_KEEP) this.events.splice(0, this.events.length - EVENT_KEEP);
    if (ev.length) this.onEvents?.(ev);
    if (this.force || s.tick % this.maxStep === 0) this.snapshot();
  }

  private snapshot() {
    this.force = false; if (!this.viewers.size) { this.hasPrev = false; return; }
    const s = this.state; flatten(s, this.cur);
    const acks = [...this.bufs].map(([slot, b]) => ({ slot, tick: Math.min(s.tick, b.lastTick) })), w = this.w;
    let delta: Uint8Array | null = null, full: Uint8Array | null = null; const evs = new Map<number, Uint8Array>();
    for (const v of this.viewers.values()) {
      if (v.link.buffered > SLOW_BYTES) { v.base = -1; this.skipped++; continue; }
      const onPrev = this.hasPrev && v.base === this.prev.tick, body = onPrev ? delta ??= encodeSnapBody(w, this.cur, this.prev, acks) : full ??= encodeSnapBody(w, this.cur, null, acks);
      const n = Math.min(this.serial - v.seen, this.events.length); let tail = evs.get(n);
      if (!tail) evs.set(n, tail = encodeSnapEvents(w, this.serial - n + 1, n ? this.events.slice(-n) : [], s.tick));
      const b = this.bufs.get(v.slot), head = encodeSnapHead(w, s.tick, onPrev ? this.prev.tick : null, !b || this.covered(b), b?.timing() ?? null);
      w.reset(); w.bytes(head); w.bytes(body); w.bytes(tail); const out = w.done();
      this.bytesSent += out.length; v.link.send(out); v.base = s.tick; v.seen = this.serial;
    }
    const t = this.prev; this.prev = this.cur; this.cur = t; this.hasPrev = true;
  }
}
