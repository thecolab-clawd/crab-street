// Full-state snapshots as deltas.
// Why it looks like this:
// - WebSockets are reliable and ordered, so "the last snapshot I sent you" is always a valid baseline: no acks needed.
//   A client that had snapshots skipped (slow socket) or has just joined gets a full one instead.
// - There is no lossy quantisation step. The server rounds its own state to float32 after every tick (`quantise`) and the
//   client does the same after every re-simulated tick, so what arrives is exactly what the server continues from and
//   prediction error is zero whenever the inputs were known.
// - The specs are typed over every key of the contract: adding a field to types.ts without adding it here fails the typecheck.
import type { BallState, ControlState, EvKind, HazardState, MatchState, PickupState, PlayerInput, PlayerState, PlayerStats, SimEvent } from '../types.ts';
import { PLAYERS } from '../constants.ts';
import { Reader, Writer } from './bytes.ts';

/** f float32 | n number, usually whole | u counts up 1 per tick | s counts up and stops at 600 | d counts down 1 per tick to 0 | q input axis, 1/127 steps.
    Only a hint for the coder: a counter that does something else is still carried exactly, it just costs bytes. */
type Kind = 'f' | 'n' | 'u' | 's' | 'd' | 'q';
type Spec<T, Skip extends keyof T = never> = { [K in Exclude<keyof T, Skip>]-?: Kind };
const PLAYER: Spec<PlayerState, 'input'> = {
  x: 'f', z: 'f', vx: 'f', vz: 'f', face: 'f', stamina: 'f', actT: 'u', act: 'n',
  y: 'f', vy: 'f', actDur: 'n', actA: 'f', skill: 'n', foot: 'n', charge: 'f', prevButtons: 'n',
  cool: 'd', noBall: 'd', held: 'n', fx: 'n', fxT: 'd', slot: 'n', combo: 'n',
  touch: 'd', comboT: 'd', bufT: 'd', buf: 'n', bufC: 'f', chargeBtn: 'n', seen: 'n', react: 'n', hit: 'n',
  burst: 'd', meetT: 'd', meetFoot: 'n', meetY: 'f',
};
const INPUT: Spec<PlayerInput> = { mx: 'q', mz: 'q', ax: 'q', az: 'q', buttons: 'n' };
const BALL: Spec<BallState> = {
  x: 'f', y: 'f', z: 'f', vx: 'f', vy: 'f', vz: 'f', sx: 'f', sy: 'f', sz: 'f',
  owner: 'n', last: 'n', prev: 'n', target: 'n', superT: 'd', superBy: 'n', wall: 's',
  kind: 'n', legs: 'n', tx: 'f', ty: 'f', tz: 'f', flight: 'n',
};
const CONTROL: Spec<ControlState> = { slot: 'n', body: 'n', next: 'n', hold: 'd', prevButtons: 'n', mute: 'n', age: 's', seen: 'n', want: 'n', coast: 'd', hx: 'q', hz: 'q' };
const PICKUP: Spec<PickupState> = { kind: 'n', x: 'f', z: 'f', t: 'd' };
const HAZARD: Spec<HazardState> = { kind: 'n', x: 'f', z: 'f', vx: 'f', vz: 'f', t: 'd', by: 'n' };
const STATS: Spec<PlayerStats> = { goals: 'n', assists: 'n', shots: 'n', tackles: 'n', megs: 'n', tricks: 'n', saves: 'n', passes: 'n', points: 'n' };
// tick travels in the frame header; score and heat are flattened by hand below
const TOP: Spec<MatchState, 'tick' | 'score' | 'heat' | 'controls' | 'ball' | 'players' | 'pickups' | 'hazards' | 'stats'> =
  { phase: 'n', phaseT: 'u', clock: 'u', golden: 'n', kickTeam: 'n', rng: 'n', scorer: 'n', assist: 'n', stuck: 'n' };

interface Part { keys: string[]; kinds: string; cap: number; at: number; size: number; }
let total = 0;
const part = (spec: object, cap: number): Part => {
  const keys = Object.keys(spec), p = { keys, kinds: Object.values(spec).join(''), cap, at: total, size: keys.length };
  total += keys.length * cap; return p;
};
const pTop = part(TOP, 1), pPair = part({ s0: 'n', s1: 'n', h0: 'f', h1: 'f' }, 1), pBall = part(BALL, 1);
const pPlayer = part(PLAYER, PLAYERS), pInput = part(INPUT, PLAYERS), pStats = part(STATS, PLAYERS);
const pControl = part(CONTROL, 16), pPickup = part(PICKUP, 16), pHazard = part(HAZARD, 64);
/** Lists whose length can change: written as counts ahead of the values. */
const LISTS: [Part, 'controls' | 'pickups' | 'hazards'][] = [[pControl, 'controls'], [pPickup, 'pickups'], [pHazard, 'hazards']];

/** The whole state as one number array with fixed positions: cheap to diff, cheap to keep as a baseline. */
export interface Flat { tick: number; counts: number[]; v: Float64Array; }
export const newFlat = (): Flat => ({ tick: 0, counts: LISTS.map(() => 0), v: new Float64Array(total) });

const put = (v: Float64Array, p: Part, i: number, o: any) => { let at = p.at + i * p.size; for (const k of p.keys) v[at++] = +o[k]; };
const get = (v: Float64Array, p: Part, i: number, o: any) => { let at = p.at + i * p.size; for (const k of p.keys) o[k] = v[at++]; };

export function flatten(s: MatchState, f: Flat): Flat {
  const v = f.v; f.tick = s.tick;
  put(v, pTop, 0, s); put(v, pBall, 0, s.ball);
  v[pPair.at] = s.score[0]; v[pPair.at + 1] = s.score[1]; v[pPair.at + 2] = s.heat[0]; v[pPair.at + 3] = s.heat[1];
  for (let i = 0; i < PLAYERS; i++) { put(v, pPlayer, i, s.players[i]); put(v, pInput, i, s.players[i].input); put(v, pStats, i, s.stats[i]); }
  LISTS.forEach(([p, key], l) => {
    const list = s[key], n = Math.min(list.length, p.cap); f.counts[l] = n;
    for (let i = 0; i < n; i++) put(v, p, i, list[i]);
    v.fill(0, p.at + n * p.size, p.at + p.cap * p.size);
  });
  return f;
}
/** Writes into an existing state (nested objects are reused). */
export function unflatten(f: Flat, s: MatchState): MatchState {
  const v = f.v; s.tick = f.tick;
  get(v, pTop, 0, s); s.golden = !!(s.golden as unknown as number); get(v, pBall, 0, s.ball);
  s.score[0] = v[pPair.at]; s.score[1] = v[pPair.at + 1]; s.heat[0] = v[pPair.at + 2]; s.heat[1] = v[pPair.at + 3];
  for (let i = 0; i < PLAYERS; i++) { get(v, pPlayer, i, s.players[i]); get(v, pInput, i, s.players[i].input); get(v, pStats, i, s.stats[i]); }
  LISTS.forEach(([p, key], l) => {
    const list = s[key] as any[]; list.length = Math.min(list.length, f.counts[l]);
    for (let i = 0; i < f.counts[l]; i++) get(v, p, i, list[i] ??= {});
  });
  return s;
}

/** Rounds state to what the wire carries. Both sides run this after every tick, and the client does so ~15 times per snapshot, so it is
    written out by hand (looping over the specs took longer than the simulation). Whole numbers need no rounding; a test fails if a fractional field is missing.
    + 0 turns -0 into 0, which the wire cannot tell apart but atan2 can. */
const r = (x: number) => Math.fround(x) + 0;
export function quantise(s: MatchState): void {
  s.heat[0] = r(s.heat[0]); s.heat[1] = r(s.heat[1]);
  const b = s.ball; b.x = r(b.x); b.y = r(b.y); b.z = r(b.z); b.vx = r(b.vx); b.vy = r(b.vy); b.vz = r(b.vz); b.sx = r(b.sx); b.sy = r(b.sy); b.sz = r(b.sz); b.tx = r(b.tx); b.ty = r(b.ty); b.tz = r(b.tz);
  for (const p of s.players) {
    p.x = r(p.x); p.y = r(p.y); p.z = r(p.z); p.vx = r(p.vx); p.vy = r(p.vy); p.vz = r(p.vz);
    p.face = r(p.face); p.actA = r(p.actA); p.charge = r(p.charge); p.bufC = r(p.bufC); p.stamina = r(p.stamina); p.meetY = r(p.meetY);
  }
  for (const p of s.pickups) { p.x = r(p.x); p.z = r(p.z); }
  for (const h of s.hazards) { h.x = r(h.x); h.z = r(h.z); h.vx = r(h.vx); h.vz = r(h.vz); }
}
export const quantiseAxis = (x: number) => (x >= -1 && x <= 1 ? Math.round(x * 127) / 127 + 0 : x > 1 ? 1 : x < -1 ? -1 : 0);
export function quantiseInput(i: PlayerInput): PlayerInput {
  return { mx: quantiseAxis(i.mx), mz: quantiseAxis(i.mz), ax: quantiseAxis(i.ax), az: quantiseAxis(i.az), buttons: i.buttons & 4095 };
}

const ZERO = new Float64Array(total), mask = new Uint8Array(8);
/** What the value would be if nothing unusual happened: counters then cost nothing. */
const guess = (kind: string, b: number, dt: number) => (kind === 'u' ? b + dt : kind === 's' ? Math.min(600, b + dt) : kind === 'd' ? Math.max(0, b - dt) : b);
function writeStruct(w: Writer, p: Part, i: number, v: Float64Array, b: Float64Array, dt: number) {
  const at = p.at + i * p.size, groups = (p.size + 7) >> 3; let any = 0; mask.fill(0);
  for (let k = 0; k < p.size; k++) if (v[at + k] !== guess(p.kinds[k], b[at + k], dt)) { mask[k >> 3] |= 1 << (k & 7); any |= 1 << (k >> 3); }
  if (groups > 1) w.u8(any);
  for (let g = 0; g < groups; g++) if (groups === 1 || any & (1 << g)) w.u8(mask[g]);
  for (let k = 0; k < p.size; k++) if (mask[k >> 3] & (1 << (k & 7))) {
    const x = v[at + k], kind = p.kinds[k];
    if (kind === 'f') w.f32(x); else if (kind === 'q') w.i8(Math.round(x * 127)); else w.num(x);
  }
}
function readStruct(r: Reader, p: Part, i: number, v: Float64Array, b: Float64Array, dt: number) {
  const at = p.at + i * p.size, groups = (p.size + 7) >> 3, any = groups > 1 ? r.u8() : 1;
  for (let g = 0; g < groups; g++) mask[g] = any & (1 << g) ? r.u8() : 0;
  for (let k = 0; k < p.size; k++) {
    const kind = p.kinds[k];
    v[at + k] = !(mask[k >> 3] & (1 << (k & 7))) ? guess(kind, b[at + k], dt) : kind === 'f' ? r.f32() : kind === 'q' ? r.i8() / 127 : r.num();
  }
}
const FIXED: [Part, number][] = [[pTop, 1], [pPair, 1], [pBall, 1], [pPlayer, PLAYERS], [pInput, PLAYERS]];
/** Stats change a few times a minute, so eight unchanged structs should not cost sixteen bytes thirty times a second. */
function writeStats(w: Writer, v: Float64Array, b: Float64Array) {
  let who = 0; for (let i = 0; i < PLAYERS; i++) for (let k = 0; k < pStats.size; k++) if (v[pStats.at + i * pStats.size + k] !== b[pStats.at + i * pStats.size + k]) who |= 1 << i;
  w.vu(who); for (let i = 0; i < PLAYERS; i++) if (who & (1 << i)) writeStruct(w, pStats, i, v, b, 0);
}
/** base null = full snapshot. */
export function encodeState(w: Writer, f: Flat, base: Flat | null) {
  const b = base ? base.v : ZERO, dt = base ? f.tick - base.tick : 0;
  for (const c of f.counts) w.u8(c);
  for (const [p, n] of FIXED) for (let i = 0; i < n; i++) writeStruct(w, p, i, f.v, b, dt);
  writeStats(w, f.v, b);
  LISTS.forEach(([p], l) => { for (let i = 0; i < f.counts[l]; i++) writeStruct(w, p, i, f.v, b, dt); });
}
export function decodeState(r: Reader, tick: number, base: Flat | null, out: Flat): Flat {
  const b = base ? base.v : ZERO, dt = base ? tick - base.tick : 0; out.tick = tick;
  LISTS.forEach(([p], l) => { const n = r.u8(); if (n > p.cap) throw new RangeError('bad count'); out.counts[l] = n; });
  for (const [p, n] of FIXED) for (let i = 0; i < n; i++) readStruct(r, p, i, out.v, b, dt);
  const who = r.vu(); for (let i = 0; i < PLAYERS; i++) {
    if (who & (1 << i)) readStruct(r, pStats, i, out.v, b, 0);
    else for (let k = 0, at = pStats.at + i * pStats.size; k < pStats.size; k++) out.v[at + k] = b[at + k];
  }
  LISTS.forEach(([p], l) => {
    for (let i = 0; i < out.counts[l]; i++) readStruct(r, p, i, out.v, b, dt);
    out.v.fill(0, p.at + out.counts[l] * p.size, p.at + p.cap * p.size);
  });
  return out;
}

/* ------------------------------------------------ events: numbered per match so a client can never see one twice */
const KINDS: Record<EvKind, 0> = { // order is the wire format: append only
  whistle: 0, kickoff: 0, touch: 0, pass: 0, lob: 0, shot: 0, super: 0, superReady: 0, bounce: 0, wall: 0, cage: 0, post: 0, net: 0,
  goal: 0, save: 0, catch: 0, tackle: 0, slide: 0, fall: 0, shove: 0, skill: 0, nutmeg: 0, combo: 0, wallpass: 0,
  pickup: 0, power: 0, hazard: 0, tea: 0, bark: 0, emote: 0, over: 0, swap: 0,
};
export const EV_KINDS = Object.keys(KINDS) as EvKind[];
const kindIndex = new Map(EV_KINDS.map((k, i) => [k, i]));
export function encodeEvents(w: Writer, firstSerial: number, list: readonly SimEvent[], tick: number) {
  w.vu(list.length); if (!list.length) return; w.vu(firstSerial);
  for (const e of list) {
    w.u8(kindIndex.get(e.k) ?? 255); w.vu(Math.max(0, tick - e.tick)); w.i8(e.p); w.i8(e.q);
    w.i16(e.x * 100); w.i16(e.y * 100); w.i16(e.z * 100); w.f32(e.v); w.num(e.id);
  }
}
export function decodeEvents(r: Reader, tick: number): { first: number; list: SimEvent[] } {
  const n = r.vu(); if (!n) return { first: 0, list: [] };
  if (n > r.left / 15) throw new RangeError('bad event count'); // 15 bytes is the smallest possible event
  const first = r.vu(), list: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    const k = EV_KINDS[r.u8()] ?? 'bark', t = tick - r.vu();
    list.push({ k, tick: t, p: r.i8(), q: r.i8(), x: r.i16() / 100, y: r.i16() / 100, z: r.i16() / 100, v: r.f32(), id: r.num() });
  }
  return { first, list };
}
