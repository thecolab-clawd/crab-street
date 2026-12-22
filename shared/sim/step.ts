// The fixed 60 Hz tick: phases around the outside, one round of play inside.
import { DT, GRAVITY, HEAT_MAX, OUTFIELD, PITCH, PLAYERS, PLAYER_R, attackDir, isKeeper, teamOf } from '../constants.ts';
import { Act, Phase } from '../types.ts';
import type { MatchConfig, MatchState, PlayerInput, SimEvent, Team } from '../types.ts';
import { HIT, flyBall, hit, inGoal } from './ball.ts';
import { blockSend, bumpBodies, meetBall, pokeSteal } from './contest.ts';
import { autoSwitch, route } from './control.ts';
import { addHeat } from './heat.ts';
import { holdBall, keeperMeets, stepKeeper } from './keeper.ts';
import { flySend } from './kick.ts';
import { atan2, clamp, cos, hyp, rand, sin } from './math.ts';
import { actPlayer, dribble, movePlayer, settleBody } from './player.ts';
import { plan } from './plan.ts';
import { tickPowers } from './powers.ts';
import { emit, toKickoff, type Ctx } from './state.ts';
import { DRIB, FLOW, HEAT, SHOT } from './tune.ts';

export function step(s: MatchState, c: MatchConfig, human: (PlayerInput | undefined)[], bots: (PlayerInput | undefined)[]): SimEvent[] {
  const x: Ctx = { s, c, ev: [] }; s.tick++; s.phaseT++;
  route(x, human, bots);
  switch (s.phase) {
    case Phase.Intro: if (s.phaseT >= (c.introTicks ?? FLOW.intro)) enter(s, Phase.Kickoff); break;
    case Phase.Kickoff: if (s.phaseT >= FLOW.kickoff) { enter(s, Phase.Play); emit(x, 'whistle'); emit(x, 'kickoff', s.ball.owner, -1, 0, s.kickTeam); } break;
    case Phase.Goal: if (s.phaseT >= (c.goalTicks ?? (c.mode === 'training' ? FLOW.goalTraining : FLOW.goal))) afterGoal(x); break;
  }
  play(x); plan(x);
  if (s.phase === Phase.Play) referee(x);
  autoSwitch(x);
  return x.ev;
}
function enter(s: MatchState, p: Phase): void { s.phase = p; s.phaseT = 0; }

function play(x: Ctx): void {
  const { s } = x, b = s.ball, live = s.phase === Phase.Play, odd = (s.tick & 1) === 1;
  // alternate who goes first, so neither team wins every tie
  for (let k = 0; k < OUTFIELD; k++) { const i = odd ? k : OUTFIELD - 1 - k; actPlayer(x, i); }
  for (let i = 0; i < OUTFIELD; i++) movePlayer(x, i);
  for (let i = OUTFIELD; i < PLAYERS; i++) stepKeeper(x, i);
  bumpBodies(x); for (let i = 0; i < PLAYERS; i++) settleBody(s.players[i], PLAYER_R);
  if (b.wall < 600) b.wall++;
  if (b.owner >= OUTFIELD) holdBall(x, b.owner);
  else if (b.owner >= 0) { dribble(x); if (live) pokeSteal(x, DRIB.poke, DRIB.pokeEdge); }
  else {
    const px = b.x, py = b.y, pz = b.z; hit.bits = 0; hit.v = 0;
    if (b.superT > 0) { flySend(x); if (live) blockSend(x, px, pz); } else { hang(x); flyBall(b); }
    if (live) { for (let i = OUTFIELD; i < PLAYERS; i++) keeperMeets(x, i, px, py, pz); meetBall(x, px, pz); }
    if (hit.bits) {
      const v = clamp(hit.v / 20, .03, 1);
      if (hit.bits & HIT.post) emit(x, 'post', b.last, -1, v); if (hit.bits & HIT.net) emit(x, 'net', b.last, -1, v);
      if (hit.bits & HIT.wall) emit(x, 'wall', b.last, -1, v); if (hit.bits & HIT.cage) emit(x, 'cage', b.last, -1, v); if (hit.bits & HIT.ground) emit(x, 'bounce', b.last, -1, v);
    }
  }
  if (live) tickPowers(x);
}

/** A cross for someone in shooting range sits up as it reaches him: time to see it, set yourself and hit it. */
function hang(x: Ctx): void {
  const b = x.s.ball; if (b.kind !== 1 || b.target < 0 || b.target >= OUTFIELD || b.y < .9 || b.vy > 1.5) return;
  const q = x.s.players[b.target]; if (Math.abs(attackDir(teamOf(b.target)) * PITCH.halfL - q.x) > 9.5 || hyp(b.x - q.x, b.z - q.z) > SHOT.hangR) return;
  b.vy += GRAVITY * SHOT.hang * DT; const k = 1 - 1.6 * DT; b.vx *= k; b.vz *= k;
}
/** Goals, clocks and anything that has gone nowhere for too long. */
function referee(x: Ctx): void {
  const { s, c } = x, b = s.ball; s.clock++;
  addHeat(x, 0, HEAT.perSecond / 60); addHeat(x, 1, HEAT.perSecond / 60);
  if (c.mode === 'training') s.heat[0] = Math.min(HEAT_MAX, s.heat[0] + .04);
  if (b.owner < 0 && inGoal(b) && Math.abs(b.z) < PITCH.goalHalfW && b.y < PITCH.goalH) return goal(x, (b.x > 0 ? 0 : 1) as Team);
  if (c.mode === 'panna' && over(x)) return finish(x);
  if (c.seconds > 0 && !s.golden && s.clock >= c.seconds * 60) { if (s.score[0] !== s.score[1]) return finish(x); s.golden = true; emit(x, 'whistle', -1, -1, 1); }
  // stuck: a dead ball nobody can reach, or one shuffled about in the same spot, gets a helpful boot from the crowd
  const still = hyp(b.vx, b.vz) < .5 && b.vy < .5; if (b.owner < 0 && still) s.stuck += 3; else if (b.owner >= 0 && still) s.stuck = Math.min(2000, s.stuck + 1); else s.stuck = Math.max(0, s.stuck - 6);
  if (b.owner < 0 && s.stuck > FLOW.stuckLoose * 3) {
    const a = atan2(-b.z, -b.x) + (rand(s) - .5); b.vx = cos(a) * 7; b.vz = sin(a) * 7; b.vy = 4.5; b.kind = 0; b.target = -1; s.stuck = 0; emit(x, 'bounce', -1, -1, .5);
  }
}
const over = (x: Ctx) => { const { s, c } = x; return s.score[0] !== s.score[1] && (s.golden || (c.target > 0 && Math.max(s.score[0], s.score[1]) >= c.target)); };
function finish(x: Ctx): void {
  const { s } = x; enter(s, Phase.Over); const w = s.score[0] > s.score[1] ? 0 : 1; emit(x, 'over', -1, -1, 1, w); emit(x, 'whistle', -1, -1, 1); mood(x, w as Team); s.ball.owner = -1;
}
function mood(x: Ctx, won: Team): void {
  for (let i = 0; i < PLAYERS; i++) { const p = x.s.players[i]; p.act = teamOf(i) === won ? Act.Celebrate : Act.Dejected; p.actT = 0; p.hit = 0; p.actDur = 0; p.skill = -1; p.charge = 0; p.chargeBtn = 0; p.buf = 0; p.bufT = 0; }
}
function goal(x: Ctx, team: Team): void {
  const { s, c } = x, b = s.ball; const by = b.superBy >= 0 && teamOf(b.superBy) === team && b.kind === 3 ? b.superBy : b.last >= 0 && teamOf(b.last) === team ? b.last : b.prev >= 0 && teamOf(b.prev) === team ? b.prev : -1;
  s.score[team]++; s.scorer = by >= 0 ? by : b.last; s.assist = -1;
  if (by >= 0) { s.stats[by].goals++; s.stats[by].points += 200; if (b.prev >= 0 && b.prev !== by && teamOf(b.prev) === team) { s.assist = b.prev; s.stats[b.prev].assists++; s.stats[b.prev].points += 100; } }
  if (c.target > 1 && c.mode !== 'training' && s.score[0] === s.score[1] && s.score[0] === c.target - 1) s.golden = true;   // one each from winning: say so
  addHeat(x, team, HEAT.goal); addHeat(x, 1 - team, HEAT.concede); s.kickTeam = (1 - team) as Team;
  emit(x, 'goal', s.scorer, s.assist, 1, team); enter(s, Phase.Goal); mood(x, team);
}
function afterGoal(x: Ctx): void {
  const { s } = x; if (over(x)) return finish(x);
  toKickoff(s, x.c); enter(s, Phase.Kickoff);
}
