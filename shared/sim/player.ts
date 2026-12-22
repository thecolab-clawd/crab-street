// One outfield body for one tick: buttons to actions, sticks to movement, and the dribble.
import { BALL_R, DT, GRAVITY, OUTFIELD, attackDir, teamOf } from '../constants.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN, Phase } from '../types.ts';
import type { PlayerState } from '../types.ts';
import { clampBody, collide } from './ball.ts';
import { party, partySteer } from './party.ts';
import { startWall, wallBall, wallBody, wallTick, wantsWall } from './wall.ts';
import { MAGNET, shoveTick, startTackle, tackleTick } from './contest.ts';
import { askYaw, canSend, launchSend, strikePass, strikeShot } from './kick.ts';
import { angDiff, atan2, clamp, cos, exp, hyp, ipow, lerp, sin, st, turnTo, wrap } from './math.ts';
import { usePower } from './powers.ts';
import { FAKE, finishSkill, pickSkill, skillBall, skillBody, skillTick, startSkill } from './skills.ts';
import { emit, type Ctx } from './state.ts';
import { committed, planStrike, strikeSteer, strikeTick } from './strike.ts';
import { CHAIN, DRIB, MOVE, PASS, POWER, SEND, SHOT, TACKLE, TOUCH } from './tune.ts';

const COFFEE = powerIndex('flatwhite'), KICKS = BTN.PASS | BTN.LOB | BTN.SHOOT;
const isKick = (a: Act) => a >= Act.Pass && a <= Act.Bicycle;
const setAct = (p: PlayerState, a: Act, dur: number) => { p.act = a; p.actT = 0; p.actDur = dur; p.hit = 0; };

export function tickTimers(p: PlayerState): void {
  if (p.cool > 0) p.cool--; if (p.noBall > 0) p.noBall--; if (p.bufT > 0 && --p.bufT === 0) p.buf = 0; if (p.touch > 0) p.touch--;
  if (p.burst > 0) p.burst--;
  if (p.comboT > 0 && --p.comboT === 0) p.combo = 0; if (p.fxT > 0 && --p.fxT === 0) p.fx = -1;
}
function startKick(x: Ctx, i: number, bit: number, charge: number): void {
  const p = x.s.players[i]; p.buf = 0; p.bufT = 0; p.react = 0; p.chargeBtn = 0; p.charge = charge;
  setAct(p, bit === BTN.SHOOT ? Act.Shoot : bit === BTN.LOB ? Act.Lob : Act.Pass, bit === BTN.SHOOT ? SHOT.dur : bit === BTN.LOB ? PASS.lobDur : PASS.dur);
  p.actA = bit === BTN.SHOOT ? (attackDir(teamOf(i)) > 0 ? 0 : Math.PI) : askYaw(p); 
  const b = x.s.ball, off = -(b.x - p.x) * sin(p.face) + (b.z - p.z) * cos(p.face), on = (b.x - p.x) * cos(p.face) + (b.z - p.z) * sin(p.face); if (on < .05 || Math.abs(off) > .6) { p.actT = -3; p.touch = Math.min(p.touch, 1); }   // it is behind him: a moment to get round it
  p.foot = Math.abs(off) > .14 ? (off > 0 ? 1 : 0) : angDiff(p.face, p.actA) > 0 ? 0 : 1; // the near foot, else the one that opens the body that way
}

export function actPlayer(x: Ctx, i: number): void {
  const { s } = x, p = s.players[i], b = s.ball, btn = p.input.buttons, down = btn & ~p.prevButtons, live = s.phase === Phase.Play, has = b.owner === i;
  p.prevButtons = btn; tickTimers(p);
  if (p.act !== Act.Run) {
    p.actT++;
    if (committed(p)) { strikeTick(x, i); if (committed(p)) { if (!live) { p.act = Act.Run; p.react = 0; } return; } }
    else if (isKick(p.act) && !p.hit) {
      if (!has) { p.act = Act.Run; p.actT = p.actDur = 0; p.charge = 0; }
      else if (p.actT >= (p.act === Act.Shoot ? SHOT.contact : p.act === Act.Lob ? PASS.lobContact : PASS.contact)) {
        const ch = p.charge; p.charge = 0; p.hit = 1; if (p.act === Act.Shoot) strikeShot(x, i, ch, b.y > .5 ? 2 : 0); else strikePass(x, i, p.act === Act.Lob, ch, false, p.actA);   // aimed where the stick was at release, not where it has wandered since
      }
    } else if (p.act === Act.FullSend) {
      if (!p.hit && !has) { p.act = Act.Run; p.actT = p.actDur = 0; }
      else if (!p.hit && p.actT >= SEND.windup) { p.hit = 1; launchSend(x, i); }
    } else if (p.act === Act.Tackle || p.act === Act.Slide) tackleTick(x, i);
    else if (p.act === Act.Shove) shoveTick(x, i);
    else if (p.act === Act.Skill) { if (b.owner !== i && !p.hit) { p.act = Act.Run; p.actT = p.actDur = 0; p.skill = -1; } else skillTick(x, i); }
    else if (p.act === Act.WallRun) wallTick(x, i);
    if (p.actDur > 0 && p.actT >= p.actDur) { if (p.act === Act.Fall) setAct(p, Act.GetUp, TACKLE.getUp); else { p.act = Act.Run; p.actT = p.actDur = 0; p.hit = 0; } }
  }
  if (!live) { p.charge = 0; p.chargeBtn = 0; p.buf = 0; p.bufT = 0; return; }
  const free = p.act === Act.Run || p.act === Act.Trap || p.act === Act.Emote || (isKick(p.act) && p.hit === 1), mine = b.owner >= 0 && teamOf(b.owner) === teamOf(i), near = has && hyp(b.x - p.x, b.z - p.z) < DRIB.kick;

  /* kicks: press starts the wind-up, release lets go. Early presses wait for the ball */
  if (down & KICKS && !(p.chargeBtn && !(btn & p.chargeBtn))) {   // (letting go of one kick as you press another: the first one counts)
    if (p.chargeBtn === BTN.SHOOT && down & BTN.PASS && has && free) { startSkill(x, i, FAKE); return; }
    p.chargeBtn = down & BTN.SHOOT || (down & BTN.LOB) || BTN.PASS; p.charge = 0; p.buf = 0; p.bufT = 0;
  }
  if (p.chargeBtn) {
    if (b.owner >= 0 && !mine) p.charge = 0;                   // no storing up a shot while they have it
    if (btn & p.chargeBtn) p.charge = Math.min(1, p.charge + 1 / (p.chargeBtn === BTN.SHOOT ? SHOT.chargeTicks : PASS.chargeTicks));
    const go = !(btn & p.chargeBtn) || (p.chargeBtn !== BTN.SHOOT && p.charge >= 1 && has);
    if (go) {
      const bit = p.chargeBtn, ch = p.charge; p.chargeBtn = 0; p.charge = 0;
      if (near && free) startKick(x, i, bit, ch);
      else if (!(b.owner >= 0 && !mine) || p.act === Act.Tackle) { p.buf = bit; p.bufC = ch; p.bufT = has ? DRIB.fetch : b.target === i ? TOUCH.bufferTarget : p.act === Act.Skill ? CHAIN.keep : TOUCH.buffer; }
    }
  }
  if (p.act === Act.Skill) {
    // chaining: name the next move during this one and it starts as soon as the feet are free; so does a pass or a shot
    if (down & BTN.SKILL && p.actT > 3) { const k = pickSkill(p); if (k >= 0) { p.buf = BTN.SKILL; p.bufT = CHAIN.keep; p.bufC = k / 32; } }
    if (has && p.bufT > 0 && p.actT >= p.actDur * CHAIN.from && b.y < 1.3) {
      const bit = p.buf, c = p.bufC; if (bit === BTN.SKILL) { const a = finishSkill(x, i); startSkill(x, i, Math.round(c * 32), a); } else if (bit & KICKS) { finishSkill(x, i); startKick(x, i, bit, c); }
    }
    return;
  }
  if (!free && p.act !== Act.FullSend) { if (down & (BTN.SKILL | BTN.TACKLE | BTN.SUPER)) { p.buf = down & BTN.SUPER || (down & BTN.SKILL) || BTN.TACKLE; p.bufT = TOUCH.buffer; } return; }
  if (!free) return;
  if (!has && (p.bufT > 0 || p.chargeBtn === BTN.SHOOT) && p.act !== Act.Emote && planStrike(x, i)) return;
  const want = down | (p.bufT > 0 ? p.buf : 0), used = () => { p.buf = 0; p.bufT = 0; };
  if (has) {
    if (p.bufT > 0 && p.buf & KICKS && b.y < 1.3 && near) { startKick(x, i, p.buf, p.bufC); return; }
    if (want & BTN.SUPER && canSend(x, i)) { used(); setAct(p, Act.FullSend, SEND.dur); p.charge = 0; p.chargeBtn = 0; p.actA = attackDir(teamOf(i)) > 0 ? 0 : Math.PI; emit(x, 'bark', i, -1, 1, -1, p); return; }
    if (want & BTN.SKILL && p.cool === 0 && b.y < 1 && !near) { if (down & BTN.SKILL) { p.buf = BTN.SKILL; p.bufT = DRIB.fetch; } }          // no foot does anything with a ball two strides off: he gets to it first
    else if (want & BTN.SKILL && p.cool === 0 && b.y < 1) { used(); if (wantsWall(p)) { startWall(x, i); return; } const k = pickSkill(p); if (k >= 0) startSkill(x, i, k); return; }
  } else {
    if (want & BTN.TACKLE && !mine) {
      if (p.cool === 0) { used(); if (btn & BTN.CLOSE) setAct(p, Act.Shove, TACKLE.shoveDur); else startTackle(x, i, (btn & BTN.SPRINT) !== 0); return; }
      if (down & BTN.TACKLE) { p.buf = BTN.TACKLE; p.bufT = TOUCH.buffer; }
    }
    if (down & (BTN.SKILL | BTN.SUPER) && (b.target === i || b.owner < 0)) { p.buf = down & BTN.SUPER || BTN.SKILL; p.bufT = TOUCH.buffer; }
    if (down & BTN.EMOTE) { setAct(p, Act.Emote, 90); emit(x, 'emote', i, -1, 1, 0, p); }
    if (down & BTN.CALL) emit(x, 'bark', i, -1, .5, 0, p);
  }
  if (down & BTN.POWERUP && p.held >= 0) usePower(x, i);
}

/** Top speed right now, m/s. */
export function topSpeed(x: Ctx, i: number): number {
  const p = x.s.players[i], btn = p.input.buttons, has = x.s.ball.owner === i, k = 1 + MOVE.paceScale * st(x.c.lineup[i].stats.pace);
  let v: number = MOVE.jog;
  if (btn & BTN.CLOSE) v = has ? MOVE.close : MOVE.jockey;
  else if (btn & BTN.SPRINT) v = lerp(MOVE.jog, MOVE.sprint, clamp(p.stamina / MOVE.tired, 0, 1));
  if (has) v *= MOVE.ballSlow; if (p.chargeBtn && has) v *= MOVE.chargeSlow; if (p.fx === COFFEE) v *= POWER.coffee; if (p.burst > 0) v *= MOVE.burst;
  return v * k;
}

export function movePlayer(x: Ctx, i: number): void {
  const { s } = x, p = s.players[i], b = s.ball, n = p.input, has = b.owner === i;
  let mx = n.mx, mz = n.mz, m = hyp(mx, mz); if (m > 1) { mx /= m; mz /= m; m = 1; } if (m < .12) mx = mz = m = 0;
  let show = false; if (s.phase !== Phase.Play) { mx = mz = m = 0; if (partySteer(x, i)) { mx = party.mx; mz = party.mz; m = hyp(mx, mz); show = true; } }
  const sprinting = (n.buttons & BTN.SPRINT) !== 0 && m > .3 && !(n.buttons & BTN.CLOSE);
  p.stamina = clamp(p.stamina + (sprinting && p.fx !== COFFEE ? -MOVE.drain : MOVE.regen) * DT, 0, 1);

  let steer = 1, drag = 0;
  switch (p.act) {
    case Act.Skill: skillBody(x, i); steer = 0; break;
    case Act.WallRun: wallBody(x, i); steer = 0; break;
    case Act.Tackle: steer = 0; drag = p.actT > 8 ? 9 : 1; lunge(p, Math.min(TACKLE.lunge, 2.5 + hyp(b.x - p.x, b.z - p.z) * 4.5)); break;
    case Act.Slide: steer = 0; drag = p.actT > 12 ? 4.2 : 1; lunge(p, TACKLE.slideSpeed); break;
    case Act.Fall: steer = 0; drag = p.y > .05 ? .5 : 6; break;
    case Act.GetUp: steer = .12; break;
    case Act.Stumble: steer = .15; drag = 3; break;
    case Act.Shove: steer = .3; break;
    case Act.FullSend: steer = .12; drag = 5; break;
    case Act.Emote: if (m > .3) { p.act = Act.Run; p.actT = p.actDur = 0; } break;
    case Act.Celebrate: case Act.Dejected: steer = .7; break;
    case Act.Pass: case Act.Lob: case Act.Shoot: case Act.Volley: case Act.Header: case Act.Bicycle: steer = p.act === Act.Bicycle ? .05 : p.hit ? .6 : .4; break;
  }
  if (drag) { const k = exp(-drag * DT); p.vx *= k; p.vz *= k; }
  if (committed(p)) { strikeSteer(x, i); steer = 0; } else if (has && hooking(p, b)) steer *= DRIB.hook;
  if (steer > 0) {
    // a ball played to you is worth meeting: a person's receiver drifts onto its line unless they clearly insist otherwise
    if (p.slot >= 0 && b.target === i && b.owner < 0 && b.kind === 1) {
      const sp = hyp(b.vx, b.vz), air = b.y > .7 || b.vy > 1; let ex: number, ez: number;
      if (air) { ex = b.tx - p.x; ez = b.tz - p.z; }
      else { const u = sp > .5 ? Math.max(0, ((p.x - b.x) * b.vx + (p.z - b.z) * b.vz) / (sp * sp)) : 0, k = sp > 5 ? u : 0; ex = b.x + b.vx * k - p.x; ez = b.z + b.vz * k - p.z; }
      const e = hyp(ex, ez), w = m ? MOVE.receiveAssist * clamp(e / .5, 0, 1) : clamp(e / .4, 0, 1);
      if (e > .05) { const q = Math.min(1, e * 1.4); mx = mx * (1 - w) + ex / e * q * w; mz = mz * (1 - w) + ez / e * q * w; m = hyp(mx, mz); }
    }
    // the touch is due and the ball is out of reach: he goes and gets it, whatever else the stick is saying. All the way, or he would hover between the two for ever
    if (has && s.phase === Phase.Play && p.act === Act.Run && p.touch <= 0 && b.y < 1.3) { const ex = b.x + b.vx * .1 - p.x, ez = b.z + b.vz * .1 - p.z, e = hyp(ex, ez); if (e > DRIB.reach - .05) { mx = ex / e; mz = ez / e; m = 1; } }
    const top = show ? party.v : topSpeed(x, i), wx = mx * top, wz = mz * top, v = hyp(p.vx, p.vz), dx = wx - p.vx, dz = wz - p.vz, dv = hyp(dx, dz);
    const a = (m ? lerp(MOVE.accLow, MOVE.accHigh, clamp(v / MOVE.sprint, 0, 1)) : MOVE.brake) * steer * DT * (has ? .94 : 1) * (p.burst > 0 && m ? MOVE.burstAcc : 1);
    if (dv <= a) { p.vx = wx; p.vz = wz; } else { p.vx += dx / dv * a; p.vz += dz / dv * a; }
    const turn = lerp(MOVE.turnLow, MOVE.turnHigh, clamp(v / MOVE.sprint, 0, 1)) * DT;
    if (isKick(p.act) && !p.hit) p.face = turnTo(p.face, p.actA, turn * 1.2);
    else if (p.act === Act.FullSend) p.face = turnTo(p.face, p.actA, turn);
    else if (n.buttons & BTN.CLOSE && !has) p.face = turnTo(p.face, atan2(b.z - p.z, b.x - p.x), turn);       // jockey: eyes on the ball
    else if (m > .1) p.face = turnTo(p.face, atan2(mz, mx), has && hooking(p, b) ? turn * .35 : turn);          // hook the ball round first, then follow it
    else if (!has && v < .6 && s.phase === Phase.Play && p.act === Act.Run) p.face = turnTo(p.face, atan2(b.z - p.z, b.x - p.x), turn * .3);
  }
  p.x += p.vx * DT; p.z += p.vz * DT;
  if (p.y > 0 || p.vy > 0) { p.vy -= GRAVITY * DT; p.y += p.vy * DT; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
}

/** Going in is a push off the ground, not a teleport of momentum. */
function lunge(p: PlayerState, v: number): void {
  if (p.actT > 5) return; p.face = turnTo(p.face, p.actA, TACKLE.turn);
  const dx = cos(p.actA) * v - p.vx, dz = sin(p.actA) * v - p.vz, d = hyp(dx, dz), k = d > TACKLE.gain ? TACKLE.gain / d : 1; p.vx += dx * k; p.vz += dz * k;
}

/** One touch: sends the ball to where the runner will want it `every` ticks from now. */
function push(x: Ctx, i: number, dx: number, dz: number, every: number, lead: number, drag: number, go: number): void {
  const b = x.s.ball, p = x.s.players[i], T = every * DT, top = topSpeed(x, i) * go, wx = dx * top, wz = dz * top, ease = Math.min(T, hyp(wx - p.vx, wz - p.vz) / MOVE.change) / 2, fx = p.x + wx * T - (wx - p.vx) * ease, fz = p.z + wz * T - (wz - p.vz) * ease;   // he is up to the new speed after 2 * ease
  const q = exp(-drag * DT), k = (1 - q) / (DT * q * (1 - ipow(q, every))); let vx = (fx + dx * lead - b.x) * k, vz = (fz + dz * lead - b.z) * k; const sp = hyp(vx, vz);
  if (sp > DRIB.maxPush) { vx *= DRIB.maxPush / sp; vz *= DRIB.maxPush / sp; }
  if (hyp(vx - b.vx, vz - b.vz) > 1.4 && hyp(p.vx, p.vz) > 1) emit(x, 'touch', i, -1, clamp(sp / 16, .05, .5));
  b.vx = vx; b.vz = vz; p.touch = every; p.foot = p.foot ? 0 : 1; if (b.last !== i) { b.prev = b.last; b.last = i; }
}
/** Taking a ball down is a touch like any other: it goes into his stride, not to a dead stop. */
export function firstTouch(x: Ctx, i: number): void {
  const p = x.s.players[i], n = p.input, m = hyp(n.mx, n.mz), v = hyp(p.vx, p.vz), go = m > .2, yaw = go ? atan2(n.mz, n.mx) : v > 1.5 ? atan2(p.vz, p.vx) : p.face, mode = go || v > 1.5 ? DRIB.jog : DRIB.still; push(x, i, cos(yaw), sin(yaw), mode[0], mode[1], DRIB.drag, go ? Math.min(1, m) : 0);
}
/** The stick has turned but the ball has not been told yet. */
function hooking(p: PlayerState, b: { vx: number; vz: number }): boolean {
  const n = p.input, m = hyp(n.mx, n.mz), bs = hyp(b.vx, b.vz); return m > .2 && bs > 1.2 && p.touch > 0 && (p.act === Act.Run || p.act === Act.Trap) && (b.vx * n.mx + b.vz * n.mz) / (bs * m) < .8;
}
/** The owned ball: pushed ahead by separate touches, rolling free in between. */
export function dribble(x: Ctx): void {
  const { s } = x, b = s.ball, i = b.owner, p = s.players[i]; if (i < 0 || i >= OUTFIELD) return;
  if (p.act === Act.Skill) { skillBall(x, i); return; } if (p.act === Act.WallRun) { wallBall(x, i); return; }
  const n = p.input, m = hyp(n.mx, n.mz), live = s.phase === Phase.Play, moving = m > .2 && live, v = hyp(p.vx, p.vz);
  const mode = n.buttons & BTN.CLOSE ? DRIB.close : !moving && v < 1.5 ? DRIB.still : n.buttons & BTN.SPRINT && v > 5.4 ? DRIB.sprint : DRIB.jog, wired = p.fx === MAGNET, drag = mode === DRIB.sprint ? DRIB.dragSprint : DRIB.drag;
  const wind = (isKick(p.act) && !p.hit) || p.act === Act.FullSend, yaw = wind ? p.face : moving ? atan2(n.mz, n.mx) : p.face, dx = cos(yaw), dz = sin(yaw);
  const every = wired ? 7 : wind ? 5 : mode[0], lead = wired ? .36 : wind ? .42 : mode[1] * (1 - .12 * st(x.c.lineup[i].stats.skill));
  const d = hyp(b.x - p.x, b.z - p.z), bs = hyp(b.vx, b.vz), turned = moving ? bs > 1.2 && (b.vx * dx + b.vz * dz) / bs < .8 : bs > 2.5 && v < 5.5; // changing direction or stopping: reach out a foot
  if (b.y > BALL_R + .01 || b.vy > 0) { b.vy -= GRAVITY * DT; b.y += b.vy * DT; if (b.y < BALL_R) { b.y = BALL_R; b.vy = b.vy < -3 ? -b.vy * .25 : 0; } }
  // a new direction does not move the ball by itself: the next touch is brought forward, and the ball rolls on until the foot is there
  if (turned && p.act === Act.Trap && p.actT > 3) { p.act = Act.Run; p.actT = p.actDur = 0; }
  if (((turned && p.act !== Act.Trap && p.touch < every - 2) || (moving && mode !== DRIB.still && bs < 1.2 && v < 2)) && !wired) p.touch = Math.min(p.touch, Math.max(2, Math.round(DRIB.turn - DRIB.turnSkill * st(x.c.lineup[i].stats.skill) - (mode === DRIB.close ? DRIB.turnClose : 0))));
  if ((d < (turned ? DRIB.stretch : DRIB.reach) || wired) && b.y < .5 && p.touch <= 0 && p.act !== Act.Stumble && !(p.act === Act.FullSend && SEND.windup - p.actT < 8)) {
    push(x, i, dx, dz, every, lead, drag, moving ? Math.min(1, m) : 0);
  }
  const k = exp(-drag * DT); b.vx *= k; b.vz *= k; b.x += b.vx * DT; b.z += b.vz * DT;
  // never inside the body: it is shepherded round the feet when turning
  const ex = b.x - p.x, ez = b.z - p.z, e = hyp(ex, ez);
  if (e < DRIB.minGap && b.y < 1) { const a = e > .02 ? atan2(ez, ex) : p.face; b.x = p.x + cos(a) * DRIB.minGap; b.z = p.z + sin(a) * DRIB.minGap; }
  collide(b); b.sz = -b.vx / BALL_R; b.sx = b.vz / BALL_R; b.sy = 0;
  if (hyp(b.x - p.x, b.z - p.z) > DRIB.lose) { b.owner = -1; b.kind = 0; b.target = -1; b.legs = -1; b.wall = 600; }
}
export function settleBody(p: PlayerState, r: number): void { clampBody(p, r); p.face = wrap(p.face); }
