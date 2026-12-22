// Bots. They see the same state a person sees, a little late, and answer with sticks and buttons like anyone else.
import { DT, OUTFIELD, PITCH, TEAM_SIZE, attackDir, isKeeper, teamOf } from '../constants.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN, Phase } from '../types.ts';
import type { Difficulty, MatchConfig, MatchState, PlayerInput } from '../types.ts';
import { onBall } from './aiball.ts';
import { angDiff, clamp, hyp, quant, rand, segDist } from './math.ts';
import { emptyInput, levelOf } from './state.ts';
import { LEVELS, type Level } from './tune.ts';

export interface Brain {
  i: number; level: Difficulty; rng: number; out: PlayerInput;
  owner: number; ownerT: number;      // who the bot believes has the ball, and for how long the truth has differed
  next: number;                       // ticks to the next decision
  tx: number; tz: number; spotT: number; run: boolean; // off-ball destination
  btn: number; btnT: number; aim: number; aimT: number; // a button being held down, and the direction it is meant for
  yaw: number; got: number;           // dribble heading, ticks on the ball
  tease: number; noise: number; powT: number; goT: number;
}
export function createBrain(c: MatchConfig, i: number): Brain {
  return { i, level: levelOf(c, teamOf(i)), rng: ((c.seed >>> 0) * 31 + i * 7919 + 17) >>> 0, out: emptyInput(), owner: -1, ownerT: 0, next: 0, tx: 0, tz: 0, spotT: 0, run: false, btn: 0, btnT: 0, aim: 0, aimT: 0, yaw: teamOf(i) === 0 ? 0 : Math.PI, got: 0, tease: 0, noise: 0, powT: 0, goT: 0 };
}
export interface Mind { s: MatchState; c: MatchConfig; i: number; br: Brain; L: Level; team: number; d: number; out: PlayerInput; }

/* ------------------------------------------------ small tools */
/** Steer to a spot and arrive, without dithering once there. */
export function goTo(m: Mind, x: number, z: number, sprint: boolean, slack = .3): number {
  const p = m.s.players[m.i], dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); if (d < slack) return d;
  const v = clamp(d / 1.3, .3, 1); m.out.mx = dx / d * v; m.out.mz = dz / d * v; if (sprint && d > 1.6 && p.stamina > .22) m.out.buttons |= BTN.SPRINT; return d;
}
export function press(m: Mind, btn: number, ticks: number, aim: number): void { m.br.btn = btn; m.br.btnT = ticks; m.br.aim = aim; }
export const foeStart = (m: Mind) => (1 - m.team) * TEAM_SIZE;
export function openness(m: Mind, x: number, z: number, cap: number): number { let o = cap; const f = foeStart(m); for (let j = f; j < f + TEAM_SIZE; j++) o = Math.min(o, hyp(m.s.players[j].x - x, m.s.players[j].z - z)); return o; }
export function lane(m: Mind, ax: number, az: number, bx: number, bz: number): number { let o = 3; const f = foeStart(m); for (let j = f; j < f + TEAM_SIZE; j++) { const q = m.s.players[j]; if (hyp(q.x - ax, q.z - az) > .35) o = Math.min(o, segDist(q.x, q.z, ax, az, bx, bz)); } return o; }

const pathX: number[] = [], pathZ: number[] = [], pathY: number[] = []; const STEP = 5, STEPS = 22;
/** Rough forecast of a free ball, five ticks at a time, with the side walls. */
function forecast(s: MatchState): void {
  const b = s.ball; let x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz; const h = STEP * DT, W = PITCH.halfW - .13, L = PITCH.halfL - .13;
  for (let k = 0; k <= STEPS; k++) {
    pathX[k] = x; pathY[k] = y; pathZ[k] = z; x += vx * h; z += vz * h;
    if (y > .2 || vy > 1) { y += vy * h - 7.5 * h * h; vy -= 15 * h; if (y < .13) { y = .13; vy = vy < -2 ? -vy * .6 : 0; } } else { const v = hyp(vx, vz), n = Math.max(0, v - (1.15 + .32 * v) * h), q = v ? n / v : 0; vx *= q; vz *= q; }
    if (Math.abs(z) > W) { z = Math.sign(z) * (2 * W - Math.abs(z)); vz *= -.74; } if (Math.abs(x) > L) { x = Math.sign(x) * (2 * L - Math.abs(x)); vx *= -.74; }
  }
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
  if (b.owner === i) { br.got++; onBall(m); } else {
    br.got = 0; br.yaw = p.face; if (br.btn & (BTN.PASS | BTN.LOB) && b.target !== i) br.btn = 0; if (!down(p.act)) { if (lazy) relaxed(m); else offBall(m); }
  }
  if (br.btnT > 0) {
    br.btnT--; out.buttons |= br.btn;
    if (br.btn & (BTN.PASS | BTN.LOB | BTN.SHOOT)) { out.mx = Math.cos(br.aim); out.mz = Math.sin(br.aim); }
    if (br.btnT === 0) { br.aimT = 4; br.btn = 0; }
  } else if (br.aimT > 0) { br.aimT--; out.mx = Math.cos(br.aim); out.mz = Math.sin(br.aim); }  // keep pointing until the foot meets it
  if (!lazy) gadgets(m);
  out.mx = quant(out.mx); out.mz = quant(out.mz); out.ax = quant(out.ax); out.az = quant(out.az); return out;
}

function relaxed(m: Mind): void { // training partners: keep a shape, never go in
  const { s, i, d } = m, r = i % TEAM_SIZE; goTo(m, -d * (5 + r * 2) + s.ball.x * .3, (r - 1) * 3.4 + s.ball.z * .25, false, .6);
}

function offBall(m: Mind): void {
  const { s, br, i, team, L } = m, b = s.ball, believe = br.owner, lead = believe >= 0 && s.ball.owner >= 0 ? believe : -1;
  if (b.superT > 0) { hold(m); return; }
  if (lead >= 0) { if (teamOf(lead) === team) support(m, lead); else defend(m, lead); return; }
  /* nobody has it: is it mine? */
  forecast(s); const me = intercept(s, i), mt = me.t, mx = me.x, mz = me.z, my = me.y; let first = true;
  if (b.target !== i) {
    if (b.target >= 0 && teamOf(b.target) === team && b.kind === 1) first = false;                    // it is his, get on with your run
    else for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) {
      if (j === i || down(s.players[j].act)) continue; const q = s.players[j], t = intercept(s, j).t - (q.slot >= 0 ? 16 : 0); // people get first refusal
      if (t < mt - (br.goT > 0 ? 6 : 0) || (t === mt && j < i)) { first = false; break; }
    }
  }
  if (br.goT > 0) br.goT--;
  const g = OUTFIELD + team; if (first && b.owner < 0 && hyp(b.x - s.players[g].x, b.z - s.players[g].z) < 2.2 && hyp(b.x - s.players[i].x, b.z - s.players[i].z) > 2.6) first = false;
  if (!first) { if (b.last >= 0 && teamOf(b.last) === team && b.target >= 0) support(m, b.target); else if (b.last >= 0 && teamOf(b.last) === team) support(m, -1); else defend(m, -1); return; }
  br.goT = 12; const dist = goTo(m, mx, mz, b.target !== i || dist2(m, mx, mz) > 1.5, .08);
  const p = s.players[i], gd = hyp(m.d * PITCH.halfL - p.x, p.z);
  // a ball dropping in front of goal is an invitation
  if ((my > .55 || (b.target === i && b.y > .8)) && gd < 9.5 && mt < 26 && dist < 1.6 && br.btnT === 0 && rand(br) < .05 + .2 * L.trick) { press(m, BTN.SHOOT, 16, shotYaw(m)); }
  else if (b.target === i && gd < 8 && mt < 10 && br.btnT === 0 && openness(m, p.x, p.z, 3) < 2 && rand(br) < .06) press(m, BTN.SHOOT, 6, shotYaw(m));
}
const dist2 = (m: Mind, x: number, z: number) => hyp(m.s.players[m.i].x - x, m.s.players[m.i].z - z);
export function shotYaw(m: Mind): number { const k = m.s.players[OUTFIELD + 1 - m.team], side = k.z > m.s.ball.z * .12 ? -1 : 1; return Math.atan2(side * .75, m.d * .66); }
function hold(m: Mind): void { const p = m.s.players[m.i]; goTo(m, p.x, p.z, false, 1); }

/* ------------------------------------------------ with the ball at a friend's feet */
function support(m: Mind, lead: number): void {
  const { s, br, i, team, d, L } = m, b = s.ball, p = s.players[i], lx = lead >= 0 ? s.players[lead].x : b.x, lz = lead >= 0 ? s.players[lead].z : b.z;
  // two jobs: one stretches the play up the pitch, the other gives an easy angle and minds the door
  let ahead = true, mate = -1;
  for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (j !== i && j !== lead) { mate = j; const a = p.x * d, q = s.players[j].x * d; ahead = Math.abs(a - q) > .4 ? a > q : i < j; }
  if (isKeeper(lead)) { ahead = mate < 0 || ahead; }
  if (--br.spotT <= 0) {
    const fresh = br.spotT < -5; br.spotT = 18 + Math.floor(rand(br) * 14); const adv = lx * d;
    const ax = isKeeper(lead) ? (ahead ? -2 : -8) : clamp(adv + (ahead ? 6.2 : -1.6), -10, 11.4), flank = Math.abs(lz) > 2.4 ? -Math.sign(lz) : p.z > lz ? 1 : -1, az = ahead ? flank * 3.4 : clamp(lz + flank * 4.6, -5.6, 5.6); let best = -99, bx = br.tx, bz = br.tz;
    for (let k = fresh ? 0 : -1; k < 14; k++) {
      const x = k < 0 ? br.tx : clamp(ax + ((k % 4) - 1.5) * 1.9, -12, 12.2) * d, z = k < 0 ? br.tz : clamp(az + ((k >> 2) - 1.4) * 2.4 + (rand(br) - .5) * .8, -6.9, 6.9);
      const dl = hyp(x - lx, z - lz); let v = openness(m, x, z, 3.6) * .55 + Math.min(1.8, lane(m, b.x, b.z, x, z)) * .8 - hyp((x * d - ax) * 1.3, z - az) * .3 - hyp(x - p.x, z - p.z) * .06;
      if (dl < 3.8) v -= (3.8 - dl) * 1.1; if (dl > 11) v -= (dl - 11) * .3; if (mate >= 0) { const q = s.players[mate], e = hyp(x - q.x - q.vx * .4, z - q.z - q.vz * .4); if (e < 4) v -= (4 - e) * .8; }
      if (x * d > 12) v -= .6; if (k < 0) v += .95; else if (!fresh) v -= Math.min(.9, hyp(x - br.tx, z - br.tz) * .11); if (v > best) { best = v; bx = x; bz = z; }   // changing your mind has a price
    }
    br.tx = bx; br.tz = bz; br.run = hyp(bx - p.x, bz - p.z) > 3 && rand(br) < L.sprint;
  }
  goTo(m, br.tx, br.tz, br.run, .55);
  if (hyp(br.tx - p.x, br.tz - p.z) > 6 && rand(br) < L.sprint * .1) br.run = true;
}

/* ------------------------------------------------ without it */
/** Ticks for a body to get to grips with the carrier. Being the wrong side counts against. */
function chase(m: Mind, j: number, bx: number, bz: number): number {
  const q = m.s.players[j], wrong = (q.x - bx) * m.d; let t = hyp(q.x + q.vx * .2 - bx, q.z + q.vz * .2 - bz) * 9 + (wrong > .3 ? 10 + wrong * 4 : 0); if (down(q.act)) t += 45;
  if (q.slot >= 0) t -= wrong < .5 && hyp(q.x - bx, q.z - bz) < 3.2 ? 20 : 0; return t;             // if a person is in front of him, leave them to it
}
function defend(m: Mind, lead: number): void {
  const { s, br, i, team, d, L } = m, b = s.ball, p = s.players[i], gx = -d * PITCH.halfL, lp = lead >= 0 && !isKeeper(lead) ? s.players[lead] : null;
  const bx = clamp(b.x + (lp ? lp.vx : b.vx * .4) * .22, -14.4, 14.4), bz = clamp(b.z + (lp ? lp.vz : b.vz * .4) * .22, -8, 8), base = team * TEAM_SIZE;
  let presser = -1, bt = 1e9; for (let j = base; j < base + TEAM_SIZE; j++) { const t = chase(m, j, bx, bz) - (j === i && br.goT > 0 ? 7 : 0); if (t < bt) { bt = t; presser = j; } }
  if (br.goT > 0) br.goT--;
  if (lead >= 0 && isKeeper(lead)) return block(m, i - base, bx);
  if (presser === i) { br.goT = 14; return pressing(m, lead, bx, bz, gx); }
  /* the other two: one covers behind, one picks up the most dangerous spare man */
  let danger = -1, dv = -99; const f = foeStart(m); for (let j = f; j < f + TEAM_SIZE; j++) if (j !== lead) { const q = s.players[j], v = -hyp(q.x - gx, q.z) + (hyp(q.x - b.x, q.z - b.z) < 9 ? 1 : 0); if (v > dv) { dv = v; danger = j; } }
  const gl = hyp(gx - bx, bz) || 1, away = clamp(gl * .42, 1.6, 4.2), cx = bx + (gx - bx) / gl * away, cz = bz - bz / gl * away;
  let kx = cx, kz = cz; if (danger >= 0) { const q = s.players[danger], qx = q.x + q.vx * .3, qz = q.z + q.vz * .3, e = hyp(gx - qx, qz) || 1; kx = qx + (gx - qx) / e * 1.1 + (bx - qx) * .1; kz = qz - qz / e * 1.1 + (bz - qz) * .1; }
  let other = -1; for (let j = base; j < base + TEAM_SIZE; j++) if (j !== i && j !== presser) other = j;
  let cover = true; if (other >= 0) { const q = s.players[other], a = hyp(p.x - cx, p.z - cz) + hyp(q.x - kx, q.z - kz), e = hyp(p.x - kx, p.z - kz) + hyp(q.x - cx, q.z - cz); cover = Math.abs(a - e) < .8 ? i < other : a < e; }
  const wx = cover ? cx : kx, wz = cover ? cz : kz;
  // drift towards a fresh target rather than twitching after every change
  if (--br.spotT <= 0 || hyp(wx - br.tx, wz - br.tz) > 1.6) { br.tx = clamp(wx, -14, 14); br.tz = clamp(wz, -7.9, 7.9); br.spotT = 10; }
  const e = goTo(m, br.tx, br.tz, dist2(m, br.tx, br.tz) > 2.6 && L.sprint > .3 && (br.tx - p.x) * d < 1, .4); if (e < 1.2) m.out.buttons |= BTN.CLOSE;
}
function block(m: Mind, r: number, bx: number): void { // their keeper has it: get back into a shape
  const { d } = m; goTo(m, clamp(-d * (r === 0 ? -3.5 : 2.5) + bx * .1, -13, 13), r === 0 ? 0 : (r === 1 ? -1 : 1) * 3.2, true, .6);
}
function pressing(m: Mind, lead: number, bx: number, bz: number, gx: number): void {
  const { s, br, i, L, out } = m, b = s.ball, p = s.players[i], gl = hyp(gx - bx, bz) || 1, db = hyp(b.x - p.x, b.z - p.z), v = lead >= 0 ? s.players[lead] : null;
  const goalSide = (p.x - b.x) * m.d < .2, gap = lead < 0 ? 0 : db > 3 ? L.press * .7 : L.press;
  let tx = bx + (gx - bx) / gl * gap, tz = bz - bz / gl * gap; if (!goalSide) { tx = bx + (gx - bx) / gl * (gap + .8); }
  goTo(m, tx, tz, db > 2.8 || !goalSide, .12);
  if (db < 2.3 && goalSide && lead >= 0) out.buttons = (out.buttons & ~BTN.SPRINT) | BTN.CLOSE;
  if (!v || p.cool > 0 || br.btnT > 0 || b.owner !== lead) return;
  if (--br.next > 0) return; br.next = 3;
  const gapB = hyp(b.x - v.x, b.z - v.z), front = Math.abs(angDiff(Math.atan2(b.z - p.z, b.x - p.x), Math.atan2(v.z - p.z, v.x - p.x))) > .25 || db < hyp(v.x - p.x, v.z - p.z);
  if (v.act === Act.FullSend) { if (db < 1.5) press(m, BTN.TACKLE, 2, 0); else if (db < 3.4 && p.stamina > .1) { press(m, BTN.TACKLE | BTN.SPRINT, 2, 0); out.buttons &= ~BTN.CLOSE; } return; }
  if (v.act === Act.Skill) { if (db < 1.4 && rand(br) > L.read && rand(br) < .25) tackle(m); return; }                 // biting at a trick is how you get beaten
  if (db < 1.3 && front && gapB > .5 && rand(br) < L.tackle * 2.2) return tackle(m);
  if (db < 1.5 && rand(br) < L.rash + (front ? L.tackle * .4 : 0)) return tackle(m);
  if (db < .95 && !front && rand(br) < .05) { press(m, BTN.TACKLE | BTN.CLOSE, 2, 0); return; }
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
  else if (p.held === P.tea) use = ours && b.x * d > 1; else if (p.held === P.sheep) use = !ours && b.owner >= 0; else if (p.held === P.pav) use = has && openness(m, p.x - Math.cos(p.face) * 2, p.z - Math.sin(p.face) * 2, 3) < 2.2;
  else if (p.held === P.jandal && !has && b.owner >= 0 && !ours && !isKeeper(b.owner)) {
    const q = s.players[b.owner], D = hyp(q.x - p.x, q.z - p.z), a = Math.atan2(q.z + q.vz * D / 15 - p.z, q.x + q.vx * D / 15 - p.x); let clear = D < 8 && D > 1; for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (j !== i && segDist(s.players[j].x, s.players[j].z, p.x, p.z, q.x, q.z) < .8) clear = false;
    if (clear) { out.ax = Math.cos(a); out.az = Math.sin(a); use = true; }
  }
  if (use && rand(br) < .6) out.buttons |= BTN.POWERUP;
}
/** Off the ball and near a pickup: take the small detour. */
function wander(m: Mind): void {
  const { s, br, i, out } = m, p = s.players[i]; if (s.ball.owner === i || br.goT > 0 || s.ball.target === i || br.btnT > 0) return;
  for (const u of s.pickups) if (u.kind >= 0) { const D = hyp(u.x - p.x, u.z - p.z); if (D < 3.2 && D > .1) { out.mx = (u.x - p.x) / D; out.mz = (u.z - p.z) / D; out.buttons &= ~BTN.CLOSE; return; } }
}
