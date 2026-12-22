// Creating, copying and blending match states.
import { BALL_R, OUTFIELD, PITCH, PLAYERS, TEAM_SIZE, attackDir, isKeeper, teamOf } from '../constants.ts';
import { Act, Phase } from '../types.ts';
import type { BallState, ControlState, ControllerDef, Difficulty, EvKind, HazardState, MatchConfig, MatchState, PickupState, PlayerInput, PlayerState, PlayerStats, SimEvent, Team } from '../types.ts';
import { angDiff, clamp, lerp, wrap } from './math.ts';
import { FLOW, POWER } from './tune.ts';

export interface Ctx { s: MatchState; c: MatchConfig; ev: SimEvent[]; }
export function emit(x: Ctx, k: EvKind, p = -1, q = -1, v = 0, id = -1, at?: { x: number; y: number; z: number }): void {
  const a = at ?? x.s.ball; x.ev.push({ k, tick: x.s.tick, p, q, x: a.x, y: a.y, z: a.z, v, id });
}
export const emptyInput = (): PlayerInput => ({ mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 });

const ORDER: Difficulty[] = ['kickabout', 'street', 'legend', 'nightmare'];
/** Skill level of a team's bots and keeper. People get team-mates who can at least pass, whatever they are up against. */
export function levelOf(c: MatchConfig, team: Team): Difficulty {
  if (c.levels) return c.levels[team];
  const mine = c.controllers.some(d => d.team === team), theirs = c.controllers.some(d => d.team !== team);
  const pair = c.controllers.filter(d => d.team === team && d.scope === 'team').length > 1; if (mine && !theirs) return ORDER[clamp(ORDER.indexOf(c.difficulty) + (pair ? 1 : 0), 1, pair ? 3 : 2)];   // two roaming people have one bot between them, so it is a good one; and nobody is handed two nightmares of their own
  return c.mode === 'training' ? 'kickabout' : c.difficulty;
}

const newPlayer = (i: number): PlayerState => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: teamOf(i) === 0 ? 0 : Math.PI, act: isKeeper(i) ? Act.KeeperReady : Act.Run, actT: 0, actDur: 0, actA: 0,
  skill: -1, foot: 1, charge: 0, stamina: 1, prevButtons: 0, cool: 0, noBall: 0, held: -1, fx: -1, fxT: 0, slot: -1, combo: 0, input: emptyInput(),
  buf: 0, bufT: 0, bufC: 0, chargeBtn: 0, touch: 0, seen: 0, comboT: 0, react: 0, hit: 0, burst: 0, meetT: 0, meetFoot: 1, meetY: 0,
});
const newStats = (): PlayerStats => ({ goals: 0, assists: 0, shots: 0, tackles: 0, megs: 0, tricks: 0, saves: 0, passes: 0, points: 0 });

export function createMatch(c: MatchConfig): MatchState {
  const seed = c.seed >>> 0;
  const s: MatchState = {
    tick: 0, phase: Phase.Intro, phaseT: 0, clock: 0, score: [0, 0], heat: [0, 0], golden: c.mode === 'golden', kickTeam: (seed & 1) as Team, rng: (seed * 2654435761 + 1) >>> 0,
    scorer: -1, assist: -1, stuck: 0, controls: [],
    ball: { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, owner: -1, last: -1, prev: -1, target: -1, superT: 0, superBy: -1, wall: 600, kind: 0, legs: -1, tx: 0, ty: 0, tz: 0, flight: 0 },
    players: Array.from({ length: PLAYERS }, (_, i) => newPlayer(i)),
    pickups: Array.from({ length: POWER.max }, (_, i) => ({ kind: -1, x: 0, z: 0, t: POWER.first + i * 260 })),
    hazards: [], stats: Array.from({ length: PLAYERS }, newStats),
  };
  setControllers(s, c, c.controllers);
  if ((c.introTicks ?? FLOW.intro) <= 0) s.phase = Phase.Kickoff;
  toKickoff(s, c);
  return s;
}

/** Put everyone in their own half with the ball on the kicking team's toe. */
export function toKickoff(s: MatchState, c: MatchConfig): void {
  const b = s.ball, kt = s.kickTeam, human = s.controls.find(k => c.controllers.find(d => d.slot === k.slot)?.team === kt);
  const taker = human ? human.body : kt * TEAM_SIZE;
  for (let i = 0; i < PLAYERS; i++) {
    const p = s.players[i], t = teamOf(i), d = attackDir(t);
    const keep = { stamina: p.stamina, held: p.held, slot: p.slot, prevButtons: p.prevButtons, input: p.input };
    Object.assign(p, newPlayer(i), keep); p.stamina = Math.max(p.stamina, .8);
    if (isKeeper(i)) { p.x = -d * (PITCH.halfL - 1.3); p.z = 0; continue; }
    if (t === kt && i === taker) { p.x = -d * .55; p.z = 0; continue; }
    // the rest fan out; ranks skip the taker so nobody stands on a team-mate
    let r = 0; for (let j = t * TEAM_SIZE; j < i; j++) if (!(t === kt && j === taker)) r++;
    const side = r % 2 ? 1 : -1;
    if (t === kt) { p.x = -d * (2.2 + (r >> 1) * 3); p.z = side * 4.2; }
    else if (r === 0) { p.x = -d * 3.6; p.z = 0; }
    else { p.x = -d * 6.2; p.z = (r % 2 ? 1 : -1) * 3.4; }
  }
  Object.assign(b, { x: -attackDir(kt) * .1, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, owner: taker, last: taker, prev: -1, target: -1, superT: 0, superBy: -1, wall: 600, kind: 0, legs: -1, tx: 0, ty: 0, tz: 0, flight: 0 });
  s.hazards.length = 0; s.stuck = 0;
}

/** Someone joined, left or changed scope. Existing controllers keep their body where they can. */
export function setControllers(s: MatchState, c: MatchConfig, defs: ControllerDef[]): void {
  c.controllers = defs;
  const used = new Set<number>(), old = s.controls, out: ControlState[] = [];
  const free = (team: number, want: number) => {
    if (want >= 0 && want < OUTFIELD && teamOf(want) === team && !used.has(want)) return want;
    for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (!used.has(j)) return j;
    return -1;
  };
  // locked bodies first, so a team controller never sits on someone's only player
  for (const d of [...defs].sort((a, b) => (a.scope === b.scope ? a.slot - b.slot : a.scope === 'player' ? -1 : 1))) {
    const prev = old.find(k => k.slot === d.slot), body = free(d.team, d.scope === 'player' ? d.body : prev?.body ?? d.body);
    if (body < 0) continue;
    used.add(body);
    out.push(prev && prev.body === body ? prev : { slot: d.slot, body, next: -1, hold: 0, prevButtons: 0, mute: 0, age: 600, seen: 0, want: 0, coast: 0, hx: 0, hz: 0 });
  }
  s.controls = out.sort((a, b) => a.slot - b.slot);
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i], k = s.controls.find(q => q.body === i), slot = k ? k.slot : -1;
    if (slot !== p.slot) { p.slot = slot; p.charge = 0; p.chargeBtn = 0; p.buf = 0; p.bufT = 0; p.input = { ...p.input, buttons: 0 }; }
  }
}

/* ------------------------------------------------ copying: called for every snapshot and every rollback, so no JSON */
const copy = <T extends object>(d: T, a: T): T => { for (const k in a) { const v = a[k]; if (typeof v !== 'object') d[k] = v; } return d; };
function copyList<T extends object>(d: T[], a: T[]): void {
  d.length = Math.min(d.length, a.length);
  for (let i = 0; i < a.length; i++) if (d[i]) copy(d[i], a[i]); else d.push({ ...a[i] });
}
export function cloneState(s: MatchState, into?: MatchState): MatchState {
  if (!into) return { ...s, score: [...s.score], heat: [...s.heat], controls: s.controls.map(k => ({ ...k })), ball: { ...s.ball }, players: s.players.map(p => ({ ...p, input: { ...p.input } })), pickups: s.pickups.map(p => ({ ...p })), hazards: s.hazards.map(h => ({ ...h })), stats: s.stats.map(t => ({ ...t })) };
  const d = into; copy(d, s);
  d.score[0] = s.score[0]; d.score[1] = s.score[1]; d.heat[0] = s.heat[0]; d.heat[1] = s.heat[1];
  copyList<ControlState>(d.controls, s.controls); copy<BallState>(d.ball, s.ball); copyList<PickupState>(d.pickups, s.pickups); copyList<HazardState>(d.hazards, s.hazards); copyList<PlayerStats>(d.stats, s.stats);
  for (let i = 0; i < s.players.length; i++) { copy<PlayerState>(d.players[i], s.players[i]); copy(d.players[i].input, s.players[i].input); }
  return d;
}
/** Draw-time blend. Everything discrete comes from b; anything that jumped further than a body can move is not smeared. */
export function lerpState(a: MatchState, b: MatchState, t: number, out: MatchState): MatchState {
  cloneState(b, out);
  if (t >= 1) return out;
  const mix = (o: { x: number; z: number; y?: number }, p: { x: number; z: number; y?: number }, q: { x: number; z: number; y?: number }, far: number) => {
    if (Math.abs(p.x - q.x) + Math.abs(p.z - q.z) > far) return;
    o.x = lerp(p.x, q.x, t); o.z = lerp(p.z, q.z, t); if (p.y !== undefined && q.y !== undefined) o.y = lerp(p.y, q.y, t);
  };
  mix(out.ball, a.ball, b.ball, 2.5);
  for (let i = 0; i < b.players.length; i++) {
    const p = a.players[i], q = b.players[i], o = out.players[i]; mix(o, p, q, 1.5);
    o.face = wrap(p.face + angDiff(p.face, q.face) * t);
    if (p.act === q.act && q.actT >= p.actT) o.actT = lerp(p.actT, q.actT, t);
  }
  for (let i = 0; i < b.hazards.length; i++) if (a.hazards[i]?.kind === b.hazards[i].kind) mix(out.hazards[i], a.hazards[i], b.hazards[i], 1.5);
  return out;
}
