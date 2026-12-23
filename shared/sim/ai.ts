// Bots. They see the same state a person sees, a little late, and answer with sticks and buttons like anyone else.
import { DT, OUTFIELD, PITCH, TEAM_SIZE, attackDir, isKeeper, teamOf } from '../constants.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN, Phase } from '../types.ts';
import type { Difficulty, MatchConfig, MatchState, PlayerInput } from '../types.ts';
import { ease } from './assist.ts';
import { heading, onBall } from './aiball.ts';
import { angDiff, atan2, clamp, cos, hyp, quant, rand, segDist, sin } from './math.ts';
import { LOOK, foresee } from './flight.ts';
import { emptyInput, levelOf } from './state.ts';
import { committed } from './strike.ts';
import { ASSIST, DEFEND, LEVELS, type Level } from './tune.ts';

export interface Brain {
  i: number; level: Difficulty; rng: number; out: PlayerInput;
  owner: number; ownerT: number;      // who the bot believes has the ball, and for how long the truth has differed
  next: number;                       // ticks to the next decision
  tx: number; tz: number; spotT: number; run: boolean; // off-ball destination
  btn: number; btnT: number; aim: number; aimT: number; // a button being held down, and the direction it is meant for
  yaw: number; got: number;           // dribble heading, ticks on the ball
  powT: number; goT: number;
  dash: number; dx: number; dz: number; saw: boolean; // a run beyond the ball: ticks left and where to; whether this pass has been reacted to
  fake: boolean;                      // the shot being wound up is a lie
  jock: number;                       // ticks spent in front of the man with the ball, showing him the way out
}
export function createBrain(c: MatchConfig, i: number): Brain {
  return { i, level: levelOf(c, teamOf(i)), rng: ((c.seed >>> 0) * 31 + i * 7919 + 17) >>> 0, out: emptyInput(), owner: -1, ownerT: 0, next: 0, tx: 0, tz: 0, spotT: 0, run: false, btn: 0, btnT: 0, aim: 0, aimT: 0, yaw: teamOf(i) === 0 ? 0 : Math.PI, got: 0, powT: 0, goT: 0, dash: 0, dx: 0, dz: 0, saw: false, fake: false, jock: 0 };
}
/** Character, from the lineup's stats: -1 well below the roster's average, 1 well above it. */
export const nature = (c: MatchConfig, i: number, k: 'pace' | 'shot' | 'pass' | 'skill' | 'tackle' | 'body') => clamp((c.lineup[i].stats[k] - MIDDLE[k]) / 22, -1, 1);
const MIDDLE = { pace: 65, shot: 67, pass: 68, skill: 68, tackle: 63, body: 60 };
export interface Mind { s: MatchState; c: MatchConfig; i: number; br: Brain; L: Level; team: number; d: number; out: PlayerInput; }

/* ------------------------------------------------ small tools */
/** Steer to a spot and arrive, without dithering once there. */
export function goTo(m: Mind, x: number, z: number, sprint: boolean, slack = .3): number {
  const p = m.s.players[m.i], dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); if (d < slack) return d;
  const v = clamp(d / 1.3, .3, 1); m.out.mx = dx / d * v; m.out.mz = dz / d * v; if (sprint && d > 1.6 && p.stamina > .22) m.out.buttons |= BTN.SPRINT; return d;
}
/** Be there when it drops: flat out until the last stride, then eyes on the ball. */
function hurry(m: Mind, x: number, z: number): void { const p = m.s.players[m.i], dx = x - p.x, dz = z - p.z, d = hyp(dx, dz) || 1, v = clamp(d / .6, 0, 1); m.out.mx = dx / d * v; m.out.mz = dz / d * v; m.out.buttons |= d > .9 ? (p.stamina > .05 ? BTN.SPRINT : 0) : BTN.CLOSE; }
export function press(m: Mind, btn: number, ticks: number, aim: number): void { m.br.btn = btn; m.br.btnT = ticks; m.br.aim = aim; }
export const foeStart = (m: Mind) => (1 - m.team) * TEAM_SIZE;
export function openness(m: Mind, x: number, z: number, cap: number): number { let o = cap; const f = foeStart(m); for (let j = f; j < f + TEAM_SIZE; j++) o = Math.min(o, hyp(m.s.players[j].x - x, m.s.players[j].z - z)); return o; }
export function lane(m: Mind, ax: number, az: number, bx: number, bz: number): number { let o = 3; const f = foeStart(m); for (let j = f; j < f + TEAM_SIZE; j++) { const q = m.s.players[j]; if (hyp(q.x - ax, q.z - az) > .35) o = Math.min(o, segDist(q.x, q.z, ax, az, bx, bz)); } return o; }
/** The same for a ball rolled at a certain pace: a man beside the far end of it has time to step across, one beside the start has not. */
export function safeLane(m: Mind, ax: number, az: number, bx: number, bz: number, speed: number): number {
  const dx = bx - ax, dz = bz - az, D = hyp(dx, dz) || 1, ux = dx / D, uz = dz / D, f = foeStart(m); let o = 3;
  for (let j = f; j < f + TEAM_SIZE; j++) {
    const q = m.s.players[j], qx = q.x + q.vx * .15 - ax, qz = q.z + q.vz * .15 - az, u = clamp(qx * ux + qz * uz, 0, D); if (down(q.act)) continue;
    for (let k = 0; k < 3; k++) { const w = Math.min(D, u + k * 1.5), e = hyp(qx - ux * w, qz - uz * w); if (w > .4) o = Math.min(o, e - Math.max(0, w / speed - .16) * 3.6); }
  }
  return o;
}

const pathX: number[] = [], pathZ: number[] = [], pathY: number[] = []; const STEP = 5, STEPS = 22, NEAR = LOOK / STEP;
/** Where a free ball is going, five ticks at a time: exactly for as long as a player could judge it, by rule of thumb after that. */
function forecast(s: MatchState): void {
  const h = STEP * DT, W = PITCH.halfW - .13, L = PITCH.halfL - .13; let x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0;
  for (let k = 0; k <= STEPS; k++) {
    if (k <= NEAR) { const f = foresee(s.ball, k * STEP); x = f.x; y = f.y; z = f.z; vx = f.vx; vy = f.vy; vz = f.vz; pathX[k] = x; pathY[k] = y; pathZ[k] = z; if (k < NEAR) continue; }
    pathX[k] = x; pathY[k] = y; pathZ[k] = z; x += vx * h; z += vz * h;
    if (y > .2 || vy > 1) { y += vy * h - 7.5 * h * h; vy -= 15 * h; if (y < .13) { y = .13; vy = vy < -2 ? -vy * .6 : 0; } } else { const v = hyp(vx, vz), n = Math.max(0, v - (1.15 + .32 * v) * h), q = v ? n / v : 0; vx *= q; vz *= q; }
    if (Math.abs(z) > W) { z = Math.sign(z) * (2 * W - Math.abs(z)); vz *= -.74; } if (Math.abs(x) > L) { x = Math.sign(x) * (2 * L - Math.abs(x)); vx *= -.74; }
  }
}
/** Taking a pass in his stride: of all the places he could meet it, the one he can run through at a good pace, preferably going forward, before anyone else is there. */
function runOnto(m: Mind): boolean {
  const { s, i, d, out } = m, p = s.players[i]; let best = 99, bk = -1, bv = 0; const f = foeStart(m);
  for (let k = 1; k <= STEPS; k++) {
    if (pathY[k] > 1.1) continue; const T = k * STEP * DT, dx = pathX[k] - p.x, dz = pathZ[k] - p.z, D = Math.max(0, hyp(dx, dz) - .35), v = D / T; if (v > 6.9) continue;
    let race = 0; for (let j = f; j < f + TEAM_SIZE; j++) { const q = s.players[j], lead = T - Math.max(0, hyp(pathX[k] - q.x - q.vx * .15, pathZ[k] - q.z - q.vz * .15) - .5) / 6.6; if (lead > -.12) race = Math.max(race, lead + .12); }
    const c = T * .9 + Math.abs(v - 4.6) * .26 - clamp(dx * d * .07, -.3, .35) + race * 3 + (D > .3 && p.vx * dx + p.vz * dz < 0 ? .15 : 0); if (c < best) { best = c; bk = k; bv = v; }
  }
  if (bk < 0) return false; const dx = pathX[bk] - p.x, dz = pathZ[bk] - p.z, e = hyp(dx, dz) || 1, q = clamp(bv / 5, .25, 1); out.mx = dx / e * q; out.mz = dz / e * q; if (bv > 5 && p.stamina > .1) out.buttons |= BTN.SPRINT; return true;
}
/** Off the ball nobody walks into a crowd: lean away from whoever is near, and well away from the man on the ball. */
function giveRoom(m: Mind, lead: number): void {
  const { s, i, out } = m, p = s.players[i]; let x = 0, z = 0;
  for (let j = 0; j < s.players.length; j++) { if (j === i) continue; const q = s.players[j], r = j === lead ? 3.4 : 2.3, dx = p.x + p.vx * .25 - q.x - q.vx * .25, dz = p.z + p.vz * .25 - q.z - q.vz * .25, e = hyp(dx, dz); if (e < r && e > .01) { const k = (r - e) / r * (j === lead ? 1.5 : 1.1); x += dx / e * k; z += dz / e * k; } }
  if (!x && !z) return; out.mx += x; out.mz += z; const l = hyp(out.mx, out.mz); if (l > 1) { out.mx /= l; out.mz /= l; } if (l < .12) out.mx = out.mz = 0;
}
const meet = { t: 0, x: 0, z: 0, y: 0 };
/** First moment this body can be where the ball is. */
export function intercept(s: MatchState, i: number): typeof meet {
  const p = s.players[i]; for (let k = 0; k <= STEPS; k++) {
    const dx = pathX[k] - (p.x + p.vx * .15), dz = pathZ[k] - (p.z + p.vz * .15), need = Math.max(0, hyp(dx, dz) - .5) / 6.6;
    if (need <= k * STEP * DT + .02 && pathY[k] < 1.6 || k === STEPS) { meet.t = Math.max(k * STEP, need * 60); meet.x = pathX[k]; meet.z = pathZ[k]; meet.y = pathY[k]; return meet; }
  }
  return meet;
}
const down = (a: Act) => a === Act.Fall || a === Act.GetUp || a === Act.Stumble;

/* ------------------------------------------------ the mind */
export function think(s: MatchState, c: MatchConfig, i: number, br: Brain): PlayerInput {
  const out = br.out; out.mx = out.mz = out.ax = out.az = 0; out.buttons = 0; if (isKeeper(i)) return out;
  const p = s.players[i], team = teamOf(i), d = attackDir(team), L = LEVELS[br.level], b = s.ball, m: Mind = { s, c, i, br, L, team, d, out };
  if (s.phase !== Phase.Play) { br.btn = 0; br.owner = s.ball.owner; br.got = 0; br.spotT = 0; if (s.phase === Phase.Kickoff) br.next = 6 + Math.floor(rand(br) * 12); return out; }
  // belief lags the truth by reaction time; your own feet you know about at once
  if (b.owner !== br.owner) { if (++br.ownerT >= L.react || b.owner === i || br.owner === i) { const same = br.owner >= 0 && b.owner >= 0 && teamOf(br.owner) === teamOf(b.owner); br.owner = b.owner; br.ownerT = 0; if (!same) br.spotT = -9; } } else br.ownerT = 0;
  const lazy = c.mode === 'training' && c.controllers.length > 0 && !c.controllers.some(q => q.team === team);
  if (b.owner >= 0) br.saw = false; else if (b.kind === 1 && b.target >= 0 && teamOf(b.target) === team && b.target !== i && !br.saw) { br.saw = true; runBeyond(m); }
  if (br.dash > 0) br.dash--;
  if (b.owner === i) { br.dash = 0; br.got++; onBall(m); } else {
    br.got = 0; if (p.meetT < 1 || p.meetT > 2) br.yaw = p.face; if (br.btn & (BTN.PASS | BTN.LOB) && b.target !== i) br.btn = 0; if (!down(p.act)) { if (lazy) relaxed(m); else offBall(m); }
  }
  if (br.btnT > 0) {
    br.btnT--; out.buttons |= br.btn;
    if (br.btn & (BTN.PASS | BTN.LOB | BTN.SHOOT)) point(m);
    if (br.btnT === 0) { if (br.fake && br.btn === BTN.SHOOT) out.buttons |= BTN.PASS; else br.aimT = 4; br.btn = 0; br.fake = false; }
  } else if (br.aimT > 0) { br.aimT--; point(m); } else if (committed(p) && p.buf === BTN.SHOOT) { const a = shotYaw(m) + (i & 1 ? 1 : -1) * L.err; out.mx = cos(a); out.mz = sin(a); }  // keep pointing until the foot meets it
  if (!lazy) gadgets(m);
  out.mx = quant(out.mx); out.mz = quant(out.mz); out.ax = quant(out.ax); out.az = quant(out.az); return out;
}

/** Say where the kick is meant to go. A shot at a ball still on its way is aimed once the swing has started: until then the stick is for running. */
function point(m: Mind): void {
  const { s, i, out, br } = m, x = cos(br.aim), z = sin(br.aim);
  if (s.ball.owner === i || committed(s.players[i])) { out.mx = x; out.mz = z; } else if (br.btn !== BTN.SHOOT) { out.ax = x; out.az = z; }
}
function relaxed(m: Mind): void { // training partners: keep a shape, never go in
  const { s, i, d } = m, r = i % TEAM_SIZE; goTo(m, -d * (5 + r * 2) + s.ball.x * .3, (r - 1) * 3.4 + s.ball.z * .25, false, .6);
}

function offBall(m: Mind): void {
  const { s, br, i, team, L } = m, b = s.ball, believe = br.owner, lead = believe >= 0 && s.ball.owner >= 0 ? believe : -1;
  if (b.superT > 0) { hold(m); return; }
  if (lead >= 0) { if (teamOf(lead) === team) { support(m, lead); giveRoom(m, lead); } else defend(m, lead); return; }
  /* nobody has it: is it mine? */
  forecast(s); const me = intercept(s, i), mt = me.t, mx = me.x, mz = me.z, my = me.y; let first = true, goer = i;
  if (b.target !== i) {
    if (b.target >= 0 && teamOf(b.target) === team && b.kind === 1) { first = false; goer = b.target; }                    // it is his, get on with your run
    else for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) {
      if (j === i || down(s.players[j].act)) continue; const q = s.players[j], t = intercept(s, j).t - (q.slot >= 0 ? 9 : 0); // people get first refusal
      if (t < mt - (br.goT > 0 ? 6 : 0) || (t === mt && j < i)) { first = false; goer = j; break; }
    }
  }
  if (br.goT > 0) br.goT--;
  const g = OUTFIELD + team; if (first && b.owner < 0 && hyp(b.x - s.players[g].x, b.z - s.players[g].z) < 2.2 && hyp(b.x - s.players[i].x, b.z - s.players[i].z) > 2.6) first = false;
  if (!first) { if (b.last >= 0 && teamOf(b.last) === team && b.target >= 0) { support(m, b.target); giveRoom(m, b.target); } else if (b.last >= 0 && teamOf(b.last) === team) { support(m, -1); giveRoom(m, goer); } else defend(m, -1, goer); return; }
  const drop = b.target === i && b.kind === 1 && (b.y > 1.3 || b.vy > 1); if (drop) { hurry(m, b.tx, b.tz); if (mt > 34) return; }
  br.goT = 12; const stride = !drop && b.target === i && b.kind === 1 && runOnto(m), dist = drop ? dist2(m, b.tx, b.tz) : stride ? dist2(m, mx, mz) : goTo(m, mx, mz, b.target !== i || dist2(m, mx, mz) > 1.5, .08);
  const p = s.players[i], gd = hyp(m.d * PITCH.halfL - p.x, p.z); if (p.meetT > 0 && p.meetT <= 2) { br.yaw = heading(m, openness(m, p.x, p.z, 6)); m.out.mx = cos(br.yaw); m.out.mz = sin(br.yaw); }   // the first touch goes where the stick points
  // a ball dropping in front of goal is an invitation
  if ((my > .55 || (b.target === i && b.y > .8)) && gd < 9.5 && mt < 34 && dist < 2.4 && br.btnT === 0 && rand(br) < .1 + .45 * L.trick) { press(m, BTN.SHOOT, 16, shotYaw(m)); }
  else if (b.target === i && gd < 8 && mt < 10 && br.btnT === 0 && openness(m, p.x, p.z, 3) < 2 && rand(br) < .06) press(m, BTN.SHOOT, 6, shotYaw(m));
}
const dist2 = (m: Mind, x: number, z: number) => hyp(m.s.players[m.i].x - x, m.s.players[m.i].z - z);
export function shotYaw(m: Mind): number { const k = m.s.players[OUTFIELD + 1 - m.team], side = k.z > m.s.ball.z * .12 ? -1 : 1; return atan2(side * .75, m.d * .66); }
function hold(m: Mind): void { const p = m.s.players[m.i]; goTo(m, p.x, p.z, false, 1); }

/* ------------------------------------------------ with the ball at a friend's feet */
/** The ball has just left a friend's foot. The passer goes for the return, the third man goes beyond: now, not when it has arrived. */
function runBeyond(m: Mind): void {
  const { s, br, i, d, L } = m, b = s.ball, p = s.players[i], q = s.players[b.target], mine = b.last === i; if (rand(br) > (mine ? .3 : .15) + .5 * L.sprint + .12 * nature(m.c, i, 'pace')) return;
  const x = clamp(Math.max(p.x * d, q.x * d) + 4.5, -6, 12) * d; let best = -9;
  for (const z of [p.z, p.z - 2.6, p.z + 2.6, -q.z * .8]) { const v = openness(m, x, z, 4) + Math.min(2, lane(m, b.tx, b.tz, x, z)) - Math.max(0, 4 - hyp(x - q.x, z - q.z)) - Math.max(0, Math.abs(z) - 6.4) * 3; if (v > best) { best = v; br.dx = x; br.dz = clamp(z, -6.6, 6.6); } }
  br.dash = 58;
}
/** Nudge a destination away from friends and their keeper, so nobody is sent to stand on a team-mate. */
function room(m: Mind, x: number, z: number, r: number): void {
  const { s, i, team } = m; spot.x = x; spot.z = z;
  for (let n = 0; n <= TEAM_SIZE; n++) { const j = n < TEAM_SIZE ? team * TEAM_SIZE + n : OUTFIELD + team; if (j === i) continue; const q = s.players[j], dx = spot.x - q.x, dz = spot.z - q.z, e = hyp(dx, dz); if (e < r) { const k = (r - e) / (e || 1); spot.x += e ? dx * k : 0; spot.z += e ? dz * k : (i < j ? r : -r); } }
}
const spot = { x: 0, z: 0 };
function support(m: Mind, lead: number): void {
  const { s, br, i, team, d, L } = m, b = s.ball, p = s.players[i], lx = lead >= 0 ? s.players[lead].x : b.x, lz = lead >= 0 ? s.players[lead].z : b.z;
  // two jobs: one stretches the play up the pitch, the other gives an easy angle and minds the door
  let ahead = true, mate = -1;
  for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (j !== i && j !== lead) { mate = j; const a = p.x * d, q = s.players[j].x * d; ahead = Math.abs(a - q) > .4 ? a > q : i < j; }
  if (isKeeper(lead)) { ahead = mate < 0 || ahead; }
  if (br.dash > 0) { if (hyp(br.dx - p.x, br.dz - p.z) > .8) { goTo(m, br.dx, br.dz, true, .5); return; } br.dash = 0; br.spotT = -9; }
  if (--br.spotT <= 0) {
    const fresh = br.spotT < -5; br.spotT = 18 + Math.floor(rand(br) * 14); const adv = lx * d;
    const ax = isKeeper(lead) ? (ahead ? -2 : -8) : clamp(adv + (ahead ? 5.6 : -1.8), -10, 11.2);
    // stretch them: one man on each side of the ball, the far one right across the pitch
    const flank = Math.abs(lz) > 1.8 ? -Math.sign(lz) : mate >= 0 && Math.abs(p.z - s.players[mate].z) > .5 ? Math.sign(p.z - s.players[mate].z) * (ahead ? 1 : -1) : i & 1 ? 1 : -1, az = ahead ? flank * 5.6 : Math.abs(lz) > 1.8 ? clamp(lz + flank * 5.4, -5.8, 5.8) : -flank * 5.6;
    let best = -99, bx = br.tx, bz = br.tz;
    for (let k = fresh ? 0 : -1; k < 14; k++) {
      const x = k < 0 ? br.tx : clamp(ax + ((k % 4) - 1.5) * 1.9, -12, 12.2) * d, z = k < 0 ? br.tz : clamp(az + ((k >> 2) - 1.4) * 2.4 + (rand(br) - .5) * .8, -6.9, 6.9);
      const dl = hyp(x - lx, z - lz); let v = openness(m, x, z, 3.6) * .55 + Math.min(1.8, lane(m, b.x, b.z, x, z)) * .8 - hyp((x * d - ax) * 1.3, z - az) * .3 - hyp(x - p.x, z - p.z) * .06;
      if (dl < 5.2) v -= (5.2 - dl) * 1.1; if (dl > 11) v -= (dl - 11) * .3; if (mate >= 0) { const q = s.players[mate], e = hyp(x - q.x - q.vx * .4, z - q.z - q.vz * .4); if (e < 5) v -= (5 - e) * .8; }
      if (x * d > 12) v -= .6; if (k < 0) v += .95; else if (!fresh) v -= Math.min(.9, hyp(x - br.tx, z - br.tz) * .11); if (v > best) { best = v; bx = x; bz = z; }   // changing your mind has a price
    }
    br.tx = bx; br.tz = bz; br.run = hyp(bx - p.x, bz - p.z) > 2.4 && (fresh || rand(br) < L.sprint);
  }
  if (!br.run && hyp(lx - p.x, lz - p.z) < 4 && L.sprint > .3) br.run = true;                    // get out of his way
  goTo(m, br.tx, br.tz, br.run, .55);
  if (hyp(br.tx - p.x, br.tz - p.z) > 6 && rand(br) < L.sprint * .1) br.run = true;
}

/* ------------------------------------------------ without it */
/** Ticks for a body to get to grips with the carrier. Being the wrong side counts against. */
function chase(m: Mind, j: number, bx: number, bz: number): number {
  const q = m.s.players[j], wrong = (q.x - bx) * m.d; let t = hyp(q.x + q.vx * .2 - bx, q.z + q.vz * .2 - bz) * 9 + (wrong > .3 ? 10 + wrong * 4 : 0); if (down(q.act)) t += 45;
  if (q.slot >= 0) t -= wrong < .5 && hyp(q.x - bx, q.z - bz) < 3.2 ? 11 : 0; return t;             // if a person is in front of him, leave them to it
}
/** One man presses. The nearest anyone else comes to the ball, m. */
const SHADOW = 3.4;
function defend(m: Mind, lead: number, goer = -1): void {
  const { s, br, i, team, d, L } = m, b = s.ball, p = s.players[i], gx = -d * PITCH.halfL, lp = lead >= 0 && !isKeeper(lead) ? s.players[lead] : null;
  const bx = clamp(b.x + (lp ? lp.vx : b.vx * .4) * .22, -14.4, 14.4), bz = clamp(b.z + (lp ? lp.vz : b.vz * .4) * .22, -8, 8), base = team * TEAM_SIZE;
  let presser = goer !== i ? goer : -1, bt = 1e9; if (presser < 0) for (let j = base; j < base + TEAM_SIZE; j++) { const t = chase(m, j, bx, bz) - (j === i && br.goT > 0 ? 7 : 0); if (t < bt) { bt = t; presser = j; } }
  if (br.goT > 0) br.goT--;
  if (lead >= 0 && isKeeper(lead)) return block(m, i - base, bx);
  if (presser !== i) br.jock = 0; if (presser === i) { br.goT = 14; return pressing(m, lead, bx, bz, gx); }
  /* the other two: one covers behind, one picks up the most dangerous spare man */
  let danger = -1, dv = -99; const f = foeStart(m); for (let j = f; j < f + TEAM_SIZE; j++) if (j !== lead) { const q = s.players[j], v = -hyp(q.x - gx, q.z) + (hyp(q.x - b.x, q.z - b.z) < 9 ? 1 : 0); if (v > dv) { dv = v; danger = j; } }
  const gl = hyp(gx - bx, bz) || 1, away = clamp(gl * .42, 2.4, 4.8), near = gl < 7, cx = bx + (gx - bx) / gl * away, cz = bz - bz / gl * away + (near ? -(Math.sign(bz) || 1) * 1.5 : 0);   // close in, the cover takes the cut-back rather than standing on the keeper
  let kx = cx, kz = cz; if (danger >= 0) { const q = s.players[danger], qx = q.x + q.vx * .3, qz = q.z + q.vz * .3, e = hyp(gx - qx, qz) || 1; kx = qx + (gx - qx) / e * 1.35 + (bx - qx) * .1; kz = qz - qz / e * 1.35 + (bz - qz) * .1; }
  let other = -1; for (let j = base; j < base + TEAM_SIZE; j++) if (j !== i && j !== presser) other = j;
  let cover = true; if (other >= 0) { const q = s.players[other], a = hyp(p.x - cx, p.z - cz) + hyp(q.x - kx, q.z - kz), e = hyp(p.x - kx, p.z - kz) + hyp(q.x - cx, q.z - cz); cover = Math.abs(a - e) < .8 ? i < other : a < e;
    if (q.slot >= 0) cover = !(hyp(q.x - gx, q.z) < hyp(bx - gx, bz) - 1 && segDist(q.x, q.z, bx, bz, gx, 0) < 1.8); }   // people wander: unless one is plainly minding the door, mind it for them
  const wx = cover ? cx : kx, wz = cover ? cz : kz;
  // drift towards a fresh target rather than twitching after every change
  if (--br.spotT <= 0 || hyp(wx - br.tx, wz - br.tz) > 1.6) { room(m, wx, wz, 1.9);
    { const ox = spot.x - bx, oz = spot.z - bz, e = hyp(ox, oz); if (e < SHADOW) { const gx1 = (gx - bx) / gl, gz1 = -bz / gl, side = ox * -gz1 + oz * gx1 < 0 ? -1 : 1; spot.x = bx + (gx1 * .8 - gz1 * side * .6) * SHADOW; spot.z = bz + (gz1 * .8 + gx1 * side * .6) * SHADOW; } }   // one man on the ball is enough: off his shoulder, not on his back
    br.tx = clamp(spot.x, -14, 14); br.tz = clamp(spot.z, -7.9, 7.9); br.spotT = 10; }
  const e = goTo(m, br.tx, br.tz, dist2(m, br.tx, br.tz) > 2.6 && L.sprint > .3 && (br.tx - p.x) * d < 1, .4); giveRoom(m, lead); if (e < 1.2) m.out.buttons |= BTN.CLOSE;
}
function block(m: Mind, r: number, bx: number): void { // their keeper has it: get back into a shape
  const { d } = m; goTo(m, clamp(-d * (r === 0 ? -3.5 : 2.5) + bx * .1, -13, 13), r === 0 ? 0 : (r === 1 ? -1 : 1) * 3.2, true, .6);
}
function pressing(m: Mind, lead: number, bx: number, bz: number, gx: number): void {
  const { s, br, i, L, out } = m, b = s.ball, p = s.players[i], gl = hyp(gx - bx, bz) || 1, db = hyp(b.x - p.x, b.z - p.z), v = lead >= 0 ? s.players[lead] : null;
  const goalSide = (p.x - b.x) * m.d < .2, room = L.press + (v && v.slot >= 0 ? ASSIST.gap * ease(s, m.c, m.team) : 0), gap = lead < 0 ? 0 : db > 3 ? room * .7 : room;
  let tx = bx + (gx - bx) / gl * gap, tz = bz - bz / gl * gap; if (!goalSide) { tx = bx + (gx - bx) / gl * (gap + .8); }
  goTo(m, tx, tz, db > 2.8 || !goalSide, .12);
  if (db < 2.3 && goalSide && lead >= 0) out.buttons = (out.buttons & ~BTN.SPRINT) | BTN.CLOSE;
  if (db < 3 && goalSide && lead >= 0) br.jock = Math.min(600, br.jock + 1); else br.jock = Math.max(0, br.jock - 2);
  if (!v || p.cool > 0 || br.btnT > 0 || b.owner !== lead) return;
  if (--br.next > 0) return; br.next = 3;
  const gapB = hyp(b.x - v.x, b.z - v.z), front = Math.abs(angDiff(atan2(b.z - p.z, b.x - p.x), atan2(v.z - p.z, v.x - p.x))) > .25 || db < hyp(v.x - p.x, v.z - p.z);
  if (v.act === Act.FullSend) { if (db < 1.5) press(m, BTN.TACKLE, 2, 0); else if (db < 3.4 && p.stamina > .1) { press(m, BTN.TACKLE | BTN.SPRINT, 2, 0); out.buttons &= ~BTN.CLOSE; } return; }
  if (v.act === Act.Skill) { if (db < 1.4 && rand(br) > L.read && rand(br) < .25) tackle(m); return; }                 // biting at a trick is how you get beaten
  // contain first. The longer he is held up the more it is on; near goal there is no time to be patient
  const T = L.tackle * (v.slot >= 0 ? 1 - ASSIST.press * Math.min(1, ease(s, m.c, m.team)) : 1) * (1 + .4 * nature(m.c, i, 'tackle')) * clamp(br.jock / DEFEND.patience, gl < 6 ? .7 : .15, 1), heavy = nature(m.c, i, 'body');
  if (heavy > -.3 && hyp(v.x - p.x, v.z - p.z) < 1.05 && rand(br) < (.02 + T) * (.4 + heavy)) { press(m, BTN.TACKLE | BTN.CLOSE, 2, 0); return; }   // big lads lean on people
  if (db < 1.3 && front && gapB > .62 && rand(br) < T * 2.2) return tackle(m);
  if (db < 1.4 && rand(br) < L.rash + (front ? T * .3 : 0)) return tackle(m);
  if (db < .95 && !front && rand(br) < .02) { press(m, BTN.TACKLE | BTN.CLOSE, 2, 0); return; }
  // last ditch
  if (!goalSide && db < 2.4 && db > 1.2 && gl < 9 && rand(br) < L.tackle * .5) { out.buttons &= ~BTN.CLOSE; press(m, BTN.TACKLE | BTN.SPRINT, 2, 0); }
}
function tackle(m: Mind): void { m.out.buttons &= ~(BTN.CLOSE | BTN.SPRINT); press(m, BTN.TACKLE, 2, 0); }

/* ------------------------------------------------ toys */
const P = { coffee: powerIndex('flatwhite'), boot: powerIndex('gumboot'), magnet: powerIndex('magnet'), jandal: powerIndex('jandal'), pav: powerIndex('pavlova'), tea: powerIndex('teabreak'), sheep: powerIndex('sheep'), moon: powerIndex('hightops') };
function gadgets(m: Mind): void {
  const { s, br, i, team, d, out } = m, p = s.players[i], b = s.ball; if (p.held < 0) { wander(m); return; }
  if (br.powT > 0) { br.powT--; return; } br.powT = 14; if (br.btnT > 0) return;
  const has = b.owner === i, ours = b.owner >= 0 && teamOf(b.owner) === team, gd = hyp(d * PITCH.halfL - p.x, p.z); let use = false;
  if (p.held === P.coffee) use = !ours || has; else if (p.held === P.boot) use = has && gd < 13; else if (p.held === P.magnet) use = has || b.owner < 0; else if (p.held === P.moon) use = ours && gd < 11;
  else if (p.held === P.tea) use = ours && b.x * d > 1; else if (p.held === P.sheep) use = !ours && b.owner >= 0; else if (p.held === P.pav) use = has && openness(m, p.x - cos(p.face) * 2, p.z - sin(p.face) * 2, 3) < 2.2;
  else if (p.held === P.jandal && !has && b.owner >= 0 && !ours && !isKeeper(b.owner)) {
    const q = s.players[b.owner], D = hyp(q.x - p.x, q.z - p.z), a = atan2(q.z + q.vz * D / 15 - p.z, q.x + q.vx * D / 15 - p.x); let clear = D < 8 && D > 1; for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (j !== i && segDist(s.players[j].x, s.players[j].z, p.x, p.z, q.x, q.z) < .8) clear = false;
    if (clear) { out.ax = cos(a); out.az = sin(a); use = true; }
  }
  if (use && rand(br) < .6) out.buttons |= BTN.POWERUP;
}
/** Off the ball and near a pickup: take the small detour. */
function wander(m: Mind): void {
  const { s, br, i, out } = m, p = s.players[i]; if (s.ball.owner === i || br.goT > 0 || s.ball.target === i || br.btnT > 0) return;
  for (const u of s.pickups) if (u.kind >= 0) { const D = hyp(u.x - p.x, u.z - p.z); if (D < 3.2 && D > .1) { out.mx = (u.x - p.x) / D; out.mz = (u.z - p.z) / D; out.buttons &= ~BTN.CLOSE; return; } }
}
