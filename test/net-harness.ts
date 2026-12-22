// Whole online matches in virtual time: the real gateway, rooms, simulation and client, joined by simulated TCP links.
// TCP never loses or reorders, so bad networks show up as latency, jitter and head-of-line stalls: everything stops, then arrives at once.
import { EventEmitter } from 'node:events';
import { Gateway } from '../server/gateway.ts'; import { Rooms } from '../server/rooms.ts'; import { readConfig } from '../server/config.ts';
import { createOnline, type NetEnv, type OnlineClient, type SocketLike } from '../client/net/online.ts';
import type { NetSession } from '../client/net/session.ts';
import type { MatchState, PlayerInput, SimEvent } from '../shared/types.ts';
import { attackDir, PITCH, TICK, teamOf } from '../shared/constants.ts';
import { ROSTER } from '../shared/content/roster.ts';

export interface Net { rtt: number; jitter: number; stallEvery: number; stallMs: number; } // stallEvery in ms of link time, 0 = never
export const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class World {
  t = 1000; private q: { at: number; n: number; f: () => void }[] = []; private n = 0; serverMs = 0;
  readonly rooms: Rooms; readonly gate: Gateway; readonly players: Player[] = []; readonly logs: string[] = [];
  now = () => this.t;
  constructor(readonly net: Net, public seed = 1, env: Record<string, string> = {}) {
    this.rooms = new Rooms(Number(env.MAX_ROOMS ?? 100), this.now, m => this.logs.push(m)); this.gate = new Gateway(this.rooms, readConfig(env as any), this.now);
    let k = 0; const start = this.t, tick = () => { const a = performance.now(); this.rooms.tick(); this.rooms.update(); this.serverMs += performance.now() - a; this.at(start + ++k * 1000 / TICK, tick); }; this.after(0, tick);
    const sweep = () => { this.gate.sweep(); this.after(2000, sweep); }; this.after(2000, sweep);
  }
  at(t: number, f: () => void) { const e = { at: t, n: this.n++, f }; let lo = 0, hi = this.q.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.q[m].at > t || (this.q[m].at === t && this.q[m].n > e.n)) lo = m + 1; else hi = m; } this.q.splice(lo, 0, e); return () => { e.f = () => {}; }; }
  after(ms: number, f: () => void) { return this.at(this.t + ms, f); }
  run(ms: number, until?: () => boolean) { const end = this.t + ms; while (this.q.length && this.q[this.q.length - 1].at <= end) { const e = this.q.pop()!; this.t = e.at; e.f(); if (until?.()) return true; } this.t = end; return false; }
  close() { this.gate.close(); }
}
/** One direction of a TCP connection. */
class Pipe {
  private last = 0; private stallAt: number; private stallEnd = 0; bytes = 0; frames = 0; inflight = 0;
  constructor(private w: World, private net: Net, private r: () => number) { this.stallAt = net.stallEvery ? w.t + net.stallEvery * (.5 + r()) : Infinity; }
  send(size: number, f: () => void) {
    const w = this.w, n = this.net; if (w.t >= this.stallAt) { this.stallEnd = w.t + n.stallMs * (.5 + this.r()); this.stallAt = this.stallEnd + n.stallEvery * (.5 + this.r()); }
    this.last = Math.max(this.last, this.stallEnd, w.t + n.rtt / 2 + this.r() * n.jitter); this.bytes += size + (size > 125 ? 4 : 2); this.frames++; this.inflight += size;
    w.at(this.last, () => { this.inflight -= size; f(); });
  }
}
class FakeServerSocket extends EventEmitter { readyState = 1; peer!: ClientSocket; get bufferedAmount() { return Math.max(0, this.peer.down.inflight - 65_536); }
  send(d: Uint8Array | string, _cb?: () => void) { const c = this.peer, copy = typeof d === 'string' ? d : d.slice().buffer; c.down.send(d.length, () => { if (c.readyState === 1) c.onmessage?.({ data: copy }); }); }
  ping() { this.peer.down.send(0, () => { if (this.peer.readyState === 1) this.peer.up.send(4, () => this.emit('pong')); }); }
  close(code = 1000) { if (this.readyState === 3) return; this.readyState = 3; this.emit('close', code); this.peer.down.send(2, () => this.peer.gone(code)); }
  terminate() { this.close(1006); } }
class ClientSocket implements SocketLike {
  binaryType = ''; readyState = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; srv = new FakeServerSocket(); up: Pipe; down: Pipe;
  constructor(private w: World, net: Net, r: () => number, dead: () => boolean) {
    this.up = new Pipe(w, net, r); this.down = new Pipe(w, net, r); this.srv.peer = this;
    this.up.send(0, () => { if (dead()) return this.gone(1006); w.gate.open(this.srv as any); this.down.send(0, () => { if (this.readyState === 0) { this.readyState = 1; this.onopen?.({}); } }); });
  }
  get bufferedAmount() { return Math.max(0, this.up.inflight - 65_536); }
  send(d: Uint8Array | string) { if (this.readyState !== 1) return; const b = typeof d === 'string' ? Buffer.from(d) : Buffer.from(d.slice()); this.up.send(b.length + 4, () => { if (this.srv.readyState === 1) { const a = performance.now(); this.srv.emit('message', b, typeof d !== 'string'); this.w.serverMs += performance.now() - a; } }); }
  close() { if (this.readyState === 3) return; this.readyState = 3; this.up.send(2, () => this.srv.close()); }
  /** Pull the plug: both ends find out at once. */
  gone(code: number) { if (this.readyState === 3) return; this.readyState = 3; if (this.srv.readyState !== 3) { this.srv.readyState = 3; this.srv.emit('close', code); } this.onclose?.({ code }); }
}

/** A scripted person: a real client driven by a simple brain that looks at what is on its own screen. */
export class Player {
  readonly api: OnlineClient; sock!: ClientSocket; heard: SimEvent[] = []; frames = 0; dead = false; stopped = false; jumps: number[] = []; private r: () => number; private lastBall = [0, 0]; bytesDown = 0; bytesUp = 0;
  brain: ((s: MatchState, me: number) => PlayerInput) | null;
  /** Called after every drawn frame, with exactly what is on this person's screen. */ watch: ((s: NetSession, v: MatchState, heard: SimEvent[]) => void) | null = null; /** Play by what is on the screen, as people do, not by the last snapshot. */ eyes = false;
  constructor(readonly w: World, readonly name: string, seed: number, net = w.net, private fps = 60, readonly mem = new Map<string, string>(), readonly shelf = new Map<string, string>()) {
    this.r = rng(seed * 7919 + w.seed); this.brain = script(rng(seed * 31 + w.seed));
    const box = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } });
    const env: NetEnv = { open: () => { this.count(); return this.sock = new ClientSocket(w, net, this.r, () => this.dead); }, now: w.now, after: (ms, f) => w.after(ms, f), store: box(mem), spare: box(shelf), onHide: f => { this.hide = f; }, page: 'https://example.test/' };
    this.api = createOnline('ws://x/ws', env); w.players.push(this); w.after(this.r() * 16, () => this.frame());
  }
  private hide = () => {}; /** The tab is closed: its own storage goes with it, what the browser keeps (`shelf`) stays. */ shut() { this.hide(); this.dead = this.stopped = true; this.sock.gone(1001); }
  me() { const p = ROSTER[0]; return { name: this.name, characterId: p.id, look: p.look, superId: p.superId, celebration: p.celebration }; }
  get session() { return this.api.session as NetSession | null; }
  count() { if (this.sock) { this.bytesDown += this.sock.down.bytes; this.bytesUp += this.sock.up.bytes; this.sock.down.bytes = this.sock.up.bytes = 0; } }
  private frame() {
    if (this.stopped) return; const s = this.session;
    if (s) {
      s.measure = true; s.update(1 / this.fps, () => { const v = this.eyes ? s.view() : s.confirmed, k = v.controls.find(c => c.slot === s.localSlots[0]); return this.brain && k ? this.brain(v, k.body) : { mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 }; });
      const v = s.view(); this.jumps.push(Math.hypot(v.ball.x - this.lastBall[0], v.ball.z - this.lastBall[1])); this.lastBall = [v.ball.x, v.ball.z]; const ev = s.drain(); this.heard.push(...ev); this.frames++; this.watch?.(s, v, ev);
    }
    this.w.after(1000 / this.fps * (.9 + this.r() * .2), () => this.frame()); // real frames are not metronomes
  }
}
/** Plays like an impatient eight-year-old: chase, swerve, sprint, shoot when near, pass now and then. Lots of input changes, which is what stresses prediction. */
export function script(r: () => number): (s: MatchState, me: number) => PlayerInput {
  let wob = 0, until = 0, press = 0, hold = 0;
  return (s, i) => {
    const p = s.players[i], b = s.ball, own = b.owner === i, mate = b.owner >= 0 && b.owner !== i && teamOf(b.owner) === teamOf(i), d = attackDir(teamOf(i));
    if (s.tick >= until) { wob = (r() - .5) * 1.4; until = s.tick + 10 + r() * 40; }
    const tx = own ? d * PITCH.halfL : mate ? b.x + d * 4 : b.x, tz = own ? 0 : mate ? b.z + (i % 3 - 1) * 5 : b.z, a = Math.atan2(tz - p.z, tx - p.x) + wob;
    if (hold > 0) hold--; else { press = 0; const q = r(); if (own && Math.abs(tx - p.x) < 9 && q < .08) { press = 8; hold = 6 + r() * 22; } else if (own && q < .015) { press = 2; hold = 5; } else if (own && q < .025) { press = 32; hold = 3; } else if (!own && !mate && Math.hypot(b.x - p.x, b.z - p.z) < 1.6 && q < .05) { press = 16; hold = 3; } else if (q > .995) { press = 64 | 128; hold = 3; } }
    return { mx: Math.cos(a), mz: Math.sin(a), ax: 0, az: 0, buttons: press | (r() < .97 && s.tick % 300 < 160 ? 1 : 0) };
  };
}
export const quantile = (a: number[], q: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; };
/** N players in one private room, match running. */
export function room(w: World, n: number, options: object = {}, nets: (Net | undefined)[] = []): Player[] {
  const base = { mode: 'first5', target: 5, seconds: 0, court: 'krd', time: 'default', ball: 'classic', difficulty: 'street', powerups: true, open: false, format: 'crew', ...options } as any;
  const ps = Array.from({ length: n }, (_, i) => new Player(w, `P${i + 1}`, i + 1, nets[i] ?? w.net)); ps[0].api.createRoom(ps[0].me(), base);
  if (!w.run(10_000, () => ps[0].api.state?.phase === 'lobby')) throw new Error('no lobby: ' + w.logs.join());
  for (const p of ps.slice(1)) p.api.joinRoom(ps[0].api.state!.code, p.me());
  if (!w.run(10_000, () => ps.every(p => p.api.state?.phase === 'lobby' && p.api.state.seats.filter(Boolean).length === n))) throw new Error('not everyone got in');
  ps[0].api.start(); if (!w.run(10_000, () => ps.every(p => p.session))) throw new Error('no match: ' + w.logs.join()); return ps;
}
