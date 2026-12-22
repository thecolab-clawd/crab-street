// Copying a match state, written out by hand. Prediction copies one for every drawn frame and every snapshot, and going over the keys in a loop
// cost more than simulating the tick. A test fills a state with distinct numbers and fails if a field is forgotten here.
import type { BallState, ControlState, HazardState, MatchState, PickupState, PlayerInput, PlayerState, PlayerStats } from '../types.ts';
const input = (d: PlayerInput, a: PlayerInput) => { d.mx = a.mx; d.mz = a.mz; d.ax = a.ax; d.az = a.az; d.buttons = a.buttons; };
function player(d: PlayerState, a: PlayerState) {
  d.x = a.x; d.y = a.y; d.z = a.z; d.vx = a.vx; d.vy = a.vy; d.vz = a.vz; d.face = a.face; d.act = a.act; d.actT = a.actT; d.actDur = a.actDur; d.actA = a.actA; d.skill = a.skill; d.foot = a.foot; d.charge = a.charge; d.stamina = a.stamina;
  d.prevButtons = a.prevButtons; d.cool = a.cool; d.noBall = a.noBall; d.held = a.held; d.fx = a.fx; d.fxT = a.fxT; d.slot = a.slot; d.combo = a.combo; d.buf = a.buf; d.bufT = a.bufT; d.bufC = a.bufC; d.chargeBtn = a.chargeBtn; d.touch = a.touch; d.seen = a.seen; d.comboT = a.comboT; d.react = a.react; d.hit = a.hit; d.burst = a.burst; d.meetT = a.meetT; d.meetFoot = a.meetFoot; d.meetY = a.meetY; input(d.input, a.input);
}
function ball(d: BallState, a: BallState) {
  d.x = a.x; d.y = a.y; d.z = a.z; d.vx = a.vx; d.vy = a.vy; d.vz = a.vz; d.sx = a.sx; d.sy = a.sy; d.sz = a.sz; d.owner = a.owner; d.last = a.last; d.prev = a.prev; d.target = a.target; d.superT = a.superT; d.superBy = a.superBy; d.wall = a.wall; d.kind = a.kind; d.legs = a.legs; d.tx = a.tx; d.ty = a.ty; d.tz = a.tz; d.flight = a.flight;
}
const control = (d: ControlState, a: ControlState) => { d.slot = a.slot; d.body = a.body; d.next = a.next; d.hold = a.hold; d.mute = a.mute; d.age = a.age; d.seen = a.seen; d.want = a.want; d.coast = a.coast; d.hx = a.hx; d.hz = a.hz; d.prevButtons = a.prevButtons; };
const pickup = (d: PickupState, a: PickupState) => { d.kind = a.kind; d.x = a.x; d.z = a.z; d.t = a.t; };
const hazard = (d: HazardState, a: HazardState) => { d.kind = a.kind; d.x = a.x; d.z = a.z; d.vx = a.vx; d.vz = a.vz; d.t = a.t; d.by = a.by; };
const stats = (d: PlayerStats, a: PlayerStats) => { d.goals = a.goals; d.assists = a.assists; d.shots = a.shots; d.tackles = a.tackles; d.megs = a.megs; d.tricks = a.tricks; d.saves = a.saves; d.passes = a.passes; d.points = a.points; };
function list<T extends object>(d: T[], a: T[], one: (d: T, a: T) => void) { if (d.length > a.length) d.length = a.length; for (let i = 0; i < a.length; i++) if (d[i]) one(d[i], a[i]); else d.push({ ...a[i] }); }
/** Makes `d` equal to `a` without creating anything, as long as the lists have been this long before. */
export function copyState(a: MatchState, d: MatchState): MatchState {
  d.tick = a.tick; d.phase = a.phase; d.phaseT = a.phaseT; d.clock = a.clock; d.golden = a.golden; d.kickTeam = a.kickTeam; d.scorer = a.scorer; d.assist = a.assist; d.stuck = a.stuck; d.rng = a.rng; d.score[0] = a.score[0]; d.score[1] = a.score[1]; d.heat[0] = a.heat[0]; d.heat[1] = a.heat[1];
  ball(d.ball, a.ball); for (let i = 0; i < a.players.length; i++) player(d.players[i], a.players[i]); list(d.controls, a.controls, control); list(d.pickups, a.pickups, pickup); list(d.hazards, a.hazards, hazard); list(d.stats, a.stats, stats); return d;
}
