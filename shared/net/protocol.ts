// Everything client and server agree on. Lobby control is small JSON text; anything at tick rate is binary.
import type { ControllerDef, LineupEntry, MatchConfig, PlayerInput, Team } from '../types.ts';
import { OUTFIELD, TEAMS, TEAM_SIZE, teamOf } from '../constants.ts';
import { Reader, Writer } from './bytes.ts';
import { decodeEvents, decodeState, encodeEvents, encodeState, type Flat } from './snapshot.ts';
import type { SimEvent } from '../types.ts';

export const LOAD_MS = 15_000;         // longest a match waits at the walk-on for somebody's slow device
export const PROTOCOL = 5;             // bump on any wire change or change to the sim (an old tab would predict with old legs), including the order of append-only content tables
/** What a seat means. 'crew': six people, one locked body each. 'duel': two people, a whole team each with switching. */
export type Format = 'crew' | 'duel';
export interface FormatDef { seats: number; scope: ControllerDef['scope']; body(seat: number): number; team(seat: number): Team; }
export const FORMATS: Record<Format, FormatDef> = {
  crew: { seats: OUTFIELD, scope: 'player', body: s => s, team: teamOf },
  duel: { seats: TEAMS, scope: 'team', body: s => s * TEAM_SIZE, team: s => s as Team },
};
export const SEATS = OUTFIELD;         // most seats any format has
export const CLAIM_MS = 20_000;        // duel: an opponent gone this long may be beaten by default
export const NAME_MAX = 14;
export const CODE_LEN = 4;
export const CODE_ALPHABET = 'CDFGHJKLMNPQRTVWXYZ'; // no vowels, so no words; no B/8, S/5, I/1, O/0
export const REJOIN_MS = 75_000;       // a dropped player's seat is held this long
export const INPUT_MAX = 32;           // most inputs one packet may carry

/** Close codes the client acts on. */
export const CLOSE = { VERSION: 4000, REPLACED: 4001, IDLE: 4002, ABUSE: 4003, FULL: 4004, KICKED: 4005 } as const;

/* ------------------------------------------------ JSON, client to server. Field shapes are checked in server/validate.ts */
export interface WireOptions {
  mode: MatchConfig['mode']; target: number; seconds: number; court: MatchConfig['court']; time: MatchConfig['time'];
  ball: string; difficulty: MatchConfig['difficulty']; powerups: boolean; open: boolean;
  format: Format;              // fixed when the room is made
}
export interface WirePlayer { name: string; characterId: string; look: LineupEntry['look']; superId: string; celebration: string; autoSwitch?: ControllerDef['autoSwitch']; /** duel only */ }
export type ClientMsg =
  | { t: 'create'; v: number; me: WirePlayer; options: WireOptions }
  | { t: 'join'; v: number; me: WirePlayer; code: string }
  | { t: 'quick'; v: number; me: WirePlayer; format: Format }
  | { t: 'resume'; v: number; token: string; ev: number }   // ev = last event serial seen
  | { t: 'me'; me: WirePlayer } | { t: 'seat'; seat: number } | { t: 'ready'; on: boolean }
  | { t: 'options'; options: Partial<WireOptions> } | { t: 'start' } | { t: 'rematch' } | { t: 'lobby' }
  | { t: 'chat'; id: number } | { t: 'leave' }
  | { t: 'loading'; on: boolean }                          // still building the court: the walk-on waits for this person, for LOAD_MS at most
  | { t: 'claim' }                                          // duel: the opponent is gone, take the win
  | { t: 'kick'; id: number } | { t: 'lock'; on: boolean }; // host of a private room, and kick only between matches. By member id: seats can change hands on the way

/* ------------------------------------------------ JSON, server to client */
export interface WireSeat extends WirePlayer { id: number; ready: boolean; host: boolean; connected: boolean; ping: number; color: string; }
export interface WireRoom {
  t: 'room'; phase: 'lobby' | 'starting' | 'playing' | 'results'; code: string; seats: (WireSeat | null)[];
  teams: [Pick<MatchConfig['teams'][0], 'name' | 'short' | 'kit'>, Pick<MatchConfig['teams'][0], 'name' | 'short' | 'kit'>];
  options: WireOptions; countdown: number;
  locked: boolean;             // nobody new gets in; people with a seat can still come back to it
  quick: boolean;              // made by quick match: the host is only whoever came first and cannot kick or lock
  claim: number;               // seconds until the person still here may claim the win, 0 = now, -1 = nothing to claim
  forfeit: Team | null;        // who won because the other side left; the score may say otherwise
}
export type ServerMsg =
  | { t: 'joined'; id: number; token: string }
  | WireRoom
  | { t: 'pings'; p: number[] }
  | { t: 'begin'; config: MatchConfig; tick: number; slot: number }
  /** Who controls whom changed. Applies from the first snapshot at or after `tick`. */
  | { t: 'crew'; tick: number; controllers: ControllerDef[]; lineup: Record<number, LineupEntry> }
  | { t: 'chat'; seat: number; id: number }
  | { t: 'came' | 'went'; name: string; team: 0 | 1 }
  | { t: 'error'; error: 'not-found' | 'full' | 'full-duel' | 'locked' | 'busy' | 'version' | 'kicked' | 'lost' }; // busy: no new room for you now

/* ------------------------------------------------ binary */
export const C_INPUT = 1, C_PING = 2, S_PONG = 2, S_SNAP = 16;

const neutral = (): PlayerInput => ({ mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 });
export const sameInput = (a: PlayerInput, b: PlayerInput) => a.mx === b.mx && a.mz === b.mz && a.ax === b.ax && a.az === b.az && a.buttons === b.buttons;
/** Input for ticks newest-n+1..newest, oldest first. The tick an input is for is also its sequence number. Runs of equal inputs cost a byte each. */
export function encodeInputs(w: Writer, newest: number, list: readonly PlayerInput[]): Uint8Array {
  w.reset(); w.u8(C_INPUT); w.u32(newest); w.u8(list.length); let prev: PlayerInput | null = null;
  for (const i of list) {
    if (prev && sameInput(prev, i)) w.u8(0);
    else { w.u8(1); w.i8(Math.round(i.mx * 127)); w.i8(Math.round(i.mz * 127)); w.i8(Math.round(i.ax * 127)); w.i8(Math.round(i.az * 127)); w.u16(i.buttons); }
    prev = i;
  }
  return w.done();
}
/** null for anything malformed. -128 is clamped so an axis can never leave -1..1. */
export function decodeInputs(b: Uint8Array): { newest: number; list: PlayerInput[] } | null {
  try {
    const r = new Reader(b); if (r.u8() !== C_INPUT) return null;
    const newest = r.u32(), n = r.u8(), list: PlayerInput[] = []; if (!n || n > INPUT_MAX) return null;
    const axis = () => Math.max(-127, r.i8()) / 127; let prev = neutral();
    for (let i = 0; i < n; i++) {
      const f = r.u8(); if (f > 1 || (!f && !i)) return null;
      if (f) prev = { mx: axis(), mz: axis(), ax: axis(), az: axis(), buttons: r.u16() & 4095 };
      list.push(prev);
    }
    return r.left ? null : { newest, list };
  } catch { return null; }
}

/** Timing feedback for one client: input for tick `tick` reached the server `margin` ticks before it was needed (negative = late). */
export interface Timing { tick: number; margin: number; }
export interface SnapshotMeta { tick: number; covered: boolean; timing: Timing | null; acks: { slot: number; tick: number }[]; }
const KEY = 1, COVERED = 2, TIMING = 4;
/** Frame = small personal head + a tail shared by everyone on the same baseline. */
export function encodeSnapHead(w: Writer, tick: number, base: number | null, covered: boolean, timing: Timing | null): Uint8Array {
  w.reset(); w.u8(S_SNAP); w.u8((base === null ? KEY : 0) | (covered ? COVERED : 0) | (timing ? TIMING : 0)); w.vu(tick);
  if (base !== null) w.vu(tick - base);
  if (timing) { w.i16(timing.tick - tick); w.i16(timing.margin * 16); }
  return w.done();
}
/** acks: last input tick consumed from each human, by slot. */
export function encodeSnapBody(w: Writer, f: Flat, base: Flat | null, acks: readonly { slot: number; tick: number }[]): Uint8Array {
  w.reset(); w.u8(acks.length); for (const a of acks) { w.u8(a.slot); w.vu(Math.max(0, f.tick - a.tick)); }
  encodeState(w, f, base); return w.done();
}
export function encodeSnapEvents(w: Writer, first: number, list: readonly SimEvent[], tick: number): Uint8Array { w.reset(); encodeEvents(w, first, list, tick); return w.done(); }

/** One-call version, for tools and tests. */
export function encodeSnapshot(f: Flat, base: Flat | null, events: readonly SimEvent[] = [], first = 1, acks: { slot: number; tick: number }[] = [], covered = false, timing: Timing | null = null): Uint8Array {
  const w = new Writer(), parts = [encodeSnapHead(w, f.tick, base ? base.tick : null, covered, timing), encodeSnapBody(w, f, base, acks), encodeSnapEvents(w, first, events, f.tick)];
  w.reset(); parts.forEach(p => w.bytes(p)); return w.done();
}
/** Throws RangeError on a damaged frame or a baseline we do not have: the client then reconnects and gets a full one. */
export function decodeSnapshot(b: Uint8Array, base: Flat | null, out: Flat): SnapshotMeta & { first: number; events: SimEvent[] } {
  const r = new Reader(b); if (r.u8() !== S_SNAP) throw new RangeError('not a snapshot');
  const flags = r.u8(), tick = r.vu(), key = !!(flags & KEY);
  if (!key) { const d = r.vu(); if (!base || base.tick !== tick - d) throw new RangeError('missing baseline'); }
  const timing = flags & TIMING ? { tick: tick + r.i16(), margin: r.i16() / 16 } : null;
  const acks: { slot: number; tick: number }[] = []; for (let n = r.u8(); n > 0; n--) acks.push({ slot: r.u8(), tick: tick - r.vu() });
  decodeState(r, tick, key ? null : base, out);
  const ev = decodeEvents(r, tick);
  return { tick, covered: !!(flags & COVERED), timing, acks, first: ev.first, events: ev.list };
}
