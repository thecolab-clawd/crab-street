// The last few seconds of play, kept as flat numbers so a replay costs nothing until somebody scores.
import type { MatchState, PlayerState, SimEvent } from '../../shared/types.ts';
import { clamp, lerp, lerpAngle } from './util.ts';

const PF = 24, BF = 15, HF = 6, HAZ = 8, PKF = 4, PK = 6; // floats per player, ball, hazard, pickup
const RATE = 60;
export interface Clip { data: Float32Array; frames: number; players: number; stride: number; events: SimEvent[]; times: Float32Array; duration: number; base: MatchState; /** seconds into the clip of the strike and the goal */ strike: number; goal: number; scorer: number; assist: number; team: number; score: number; superId: string | null; }

export class Recorder {
  private data: Float32Array; private times: Float32Array; private n = 0; private head = 0; private stride: number; private last = -1; private events: { t: number; e: SimEvent }[] = []; clock = 0;
  constructor(private players: number, seconds = 9, private cap = seconds * RATE) { this.stride = players * PF + BF + HAZ * HF + PK * PKF; this.data = new Float32Array(cap * this.stride); this.times = new Float32Array(cap); }
  /** `dt` is match time, not wall time, so slow motion and hit-stop leave no trace in the recording. */
  push(s: MatchState, events: readonly SimEvent[], dt: number) {
    this.clock += dt; for (const e of events) this.events.push({ t: this.clock, e: { ...e } });
    if (this.events.length > 600) this.events.splice(0, 200);
    if (this.clock - this.last < .9 / RATE) return; this.last = this.clock;
    write(s, this.data, this.head * this.stride, this.players); this.times[this.head] = this.clock; this.head = (this.head + 1) % this.cap; this.n = Math.min(this.cap, this.n + 1);
  }
  /** Copy out the last `seconds` as something that outlives the ring. */
  clip(seconds: number, s: MatchState, after = 0): Clip | null {
    if (this.n < 20) return null; const from = this.clock - seconds; let first = -1; const idx: number[] = [];
    for (let k = 0; k < this.n; k++) { const i = (this.head - this.n + k + this.cap * 2) % this.cap; if (this.times[i] < from) continue; if (first < 0) first = this.times[i]; idx.push(i); }
    if (idx.length < 10) return null; const data = new Float32Array(idx.length * this.stride), times = new Float32Array(idx.length); idx.forEach((i, k) => { data.set(this.data.subarray(i * this.stride, (i + 1) * this.stride), k * this.stride); times[k] = this.times[i] - first; });
    const events = this.events.filter(e => e.t >= first).map(e => ({ ...e.e, tick: Math.round((e.t - first) * 1000) })); // tick now means ms into the clip
    return { data, times, frames: idx.length, players: this.players, stride: this.stride, events, duration: times[idx.length - 1] - after, base: structuredClone(s), strike: 0, goal: 0, scorer: -1, assist: -1, team: 0, score: 0, superId: null };
  }
  reset() { this.n = this.head = 0; this.last = -1; this.clock = 0; this.events.length = 0; }
}
function write(s: MatchState, a: Float32Array, o: number, players: number) {
  for (let i = 0; i < players; i++) { const p = s.players[i]; a.set([p.x, p.y, p.z, p.vx, p.vy, p.vz, p.face, p.act, p.actT, p.actDur, p.actA, p.skill, p.foot, p.charge, p.stamina, p.cool, p.held, p.fx, p.fxT, p.slot, p.combo, p.input.mx, p.input.mz, p.input.buttons], o); o += PF; }
  const b = s.ball; a.set([b.x, b.y, b.z, b.vx, b.vy, b.vz, b.sx, b.sy, b.sz, b.owner, b.last, b.target, b.superT, b.superBy, b.wall], o); o += BF;
  for (let i = 0; i < HAZ; i++) { const h = s.hazards[i]; if (h) a.set([h.kind, h.x, h.z, h.vx, h.vz, h.t], o); else a.fill(-1, o, o + HF); o += HF; }
  for (let i = 0; i < PK; i++) { const h = s.pickups[i]; if (h) a.set([h.kind, h.x, h.z, h.t], o); else a.fill(-1, o, o + PKF); o += PKF; }
}
/** Read a clip at `t` seconds into `out` (a full MatchState, usually clip.base). */
export function readClip(c: Clip, t: number, out: MatchState): MatchState {
  t = clamp(t, 0, c.times[c.frames - 1]); let lo = 0, hi = c.frames - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c.times[m] <= t) lo = m; else hi = m; }
  const k = clamp((t - c.times[lo]) / Math.max(1e-5, c.times[hi] - c.times[lo])), A = c.data, a0 = lo * c.stride, b0 = hi * c.stride; let j = 0;
  const L = (i: number) => lerp(A[a0 + j + i], A[b0 + j + i], k), S = (i: number) => A[a0 + j + i];
  for (let i = 0; i < c.players; i++, j += PF) {
    const p = out.players[i] as PlayerState, far = Math.hypot(A[a0 + j] - A[b0 + j], A[a0 + j + 2] - A[b0 + j + 2]) > 1.5, G = far ? S : L; // do not slide people across a reset
    p.x = G(0); p.y = G(1); p.z = G(2); p.vx = L(3); p.vy = L(4); p.vz = L(5); p.face = lerpAngle(S(6), A[b0 + j + 6], k); const same = S(7) === A[b0 + j + 7] && A[b0 + j + 8] >= S(8);
    p.act = S(7); p.actT = same ? L(8) : S(8) + k; p.actDur = S(9); p.actA = S(10); p.skill = S(11); p.foot = S(12); p.charge = L(13); p.stamina = S(14); p.cool = S(15); p.held = S(16); p.fx = S(17); p.fxT = S(18); p.slot = S(19); p.combo = S(20); p.input.mx = S(21); p.input.mz = S(22); p.input.buttons = S(23);
  }
  const b = out.ball, far = Math.hypot(A[a0 + j] - A[b0 + j], A[a0 + j + 2] - A[b0 + j + 2]) > 2.5, G = far ? S : L;
  b.x = G(0); b.y = G(1); b.z = G(2); b.vx = L(3); b.vy = L(4); b.vz = L(5); b.sx = S(6); b.sy = S(7); b.sz = S(8); b.owner = S(9); b.last = S(10); b.target = S(11); b.superT = S(12); b.superBy = S(13); b.wall = S(14); j += BF;
  out.hazards.length = 0; for (let i = 0; i < HAZ; i++, j += HF) if (S(0) >= 0) out.hazards.push({ kind: S(0), x: L(1), z: L(2), vx: S(3), vz: S(4), t: S(5), by: -1 });
  for (let i = 0; i < PK; i++, j += PKF) { const q = out.pickups[i]; if (q) { q.kind = S(0); q.x = S(1); q.z = S(2); q.t = S(3); } }
  return out;
}
