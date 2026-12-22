// First-time strikes, on the floor and out of the air. Decided early and kept: see where the ball will be, choose the tick and the place,
// start the act then, bring the body there, and hit it on that tick. A strike under way is a kick act with `react` 1 and `hit` 0.
// Its actT runs up to CONTACT from below, so it is negative for the first part of a long wind-up.
import { DT, GRAVITY, PITCH, attackDir, teamOf } from '../constants.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN } from '../types.ts';
import type { PlayerState } from '../types.ts';
import { angDiff, atan2, clamp, cos, hyp, sin, turnTo, wrap } from './math.ts';
import { LOOK, foresee } from './flight.ts';
import { askYaw, strikePass, strikeShot } from './kick.ts';
import { boards } from './wall.ts';
import type { Ctx } from './state.ts';
import { CONTACT, MOVE, SHOT, STRIKE, TOUCH, WALL } from './tune.ts';

const BOOTS = powerIndex('hightops'), KICKS = BTN.PASS | BTN.LOB | BTN.SHOOT;
const isKick = (a: Act) => a >= Act.Pass && a <= Act.Bicycle;
/** On his way to meeting a ball he does not have yet. */
export const committed = (p: PlayerState) => p.react === 1 && p.hit === 0 && isKick(p.act);
/** Ticks until the foot arrives. */
export const due = (p: PlayerState) => CONTACT[p.act] - p.actT;
const abort = (p: PlayerState) => { p.act = Act.Run; p.actT = p.actDur = p.react = 0; p.bufT = Math.min(p.bufT, TOUCH.buffer); p.meetT = 0; };

/** Where the ball should be when it is struck, from the body: ahead, and out to the side of the kicking foot. */
const spot = (a: Act) => (a === Act.Header ? STRIKE.head : a === Act.Bicycle ? STRIKE.bike : a === Act.Pass || a === Act.Lob ? STRIKE.pass : a === Act.Volley ? STRIKE.volley : STRIKE.shot);
/** The way he will be facing by then: square enough to the target to swing at it, or turned right away from it for the overhead. */
function facing(p: PlayerState, a: Act, n: number): number {
  const want = a === Act.Bicycle ? wrap(p.actA + Math.PI) : p.actA, off = angDiff(want, p.face), open = a === Act.Bicycle ? .15 : a === Act.Pass || a === Act.Lob ? .8 : .45;
  return turnTo(p.face, wrap(want + clamp(off, -open, open)), MOVE.turnHigh * DT * n);
}
const goal = { x: 0, z: 0, f: 0 };
function stand(p: PlayerState, a: Act, foot: number, n: number, bx: number, bz: number): typeof goal {
  const f = facing(p, a, n), [ahead, out] = spot(a), c = cos(f), s = sin(f), r = foot ? out : -out; goal.x = bx - c * ahead + s * r; goal.z = bz - s * ahead - c * r; goal.f = f; return goal;
}
/** How far he can shift himself in n ticks beyond where he is drifting anyway. */
const give = (n: number) => .5 * STRIKE.acc * (n * DT) * (n * DT);
const miss = (p: PlayerState, n: number) => hyp(goal.x - p.x - p.vx * n * DT, goal.z - p.z - p.vz * n * DT);
const ceiling = (p: PlayerState) => (p.fx === BOOTS ? TOUCH.moonH : boards(p.x, p.z).d < WALL.kick ? TOUCH.wallH : TOUCH.strikeH);   // the boards give you a leg up

/** The highest his feet can be n ticks after he decides to jump. */
const spring = (p: PlayerState) => (p.fx === BOOTS ? STRIKE.springy : STRIKE.spring);
function lift(p: PlayerState, n: number): number { const v = spring(p), T = Math.min(n * DT, v / GRAVITY); return v * T - .5 * GRAVITY * T * T; }

const best = { n: 0, act: Act.Run as Act, foot: 1, aim: 0 };
/** The best meeting this body can make with a free ball. False if there is none. */
function seek(x: Ctx, i: number, bit: number, airOnly: boolean): boolean {
  const { s } = x, p = s.players[i], b = s.ball, d = attackDir(teamOf(i)), shoot = bit === BTN.SHOOT, top = ceiling(p), keepA = p.actA; let cost = 9; best.n = 0;
  if (hyp(b.x - p.x, b.z - p.z) > 16) return false;
  for (let n = Math.max(STRIKE.min[shoot ? Act.Shoot : Act.Pass], p.noBall + 1); n <= LOOK; n++) {
    const c = foresee(b, n), h = c.y, near = hyp(c.x - p.x, c.z - p.z); if (h > top || near > give(n) + 1 + hyp(p.vx, p.vz) * n * DT || Math.abs(c.x) > PITCH.halfL - .3) continue;
    if (airOnly && h < STRIKE.low) continue;
    const aim = shoot ? atan2(clamp(p.input.mz, -1, 1) * 1.4 - c.z, d * PITCH.halfL - c.x) : askYaw(p), away = shoot && h > STRIKE.over && n >= STRIKE.min[Act.Bicycle] && Math.abs(angDiff(p.face, aim)) > STRIKE.back;
    const a: Act = h > 1.35 ? (away ? Act.Bicycle : Act.Header) : shoot ? (h > STRIKE.low ? (away ? Act.Bicycle : Act.Volley) : Act.Shoot) : bit === BTN.LOB ? Act.Lob : Act.Pass;
    if (n < STRIKE.min[a] || (a === Act.Header && h > STRIKE.brow + .12 + lift(p, n))) continue; p.actA = aim;
    for (let foot = 0; foot < 2; foot++) {
      stand(p, a, foot, n, c.x, c.z); const e = miss(p, n), turned = Math.abs(angDiff(goal.f, a === Act.Bicycle ? wrap(aim + Math.PI) : aim)); if (e > give(n) + STRIKE.slack || hyp(goal.x - p.x, goal.z - p.z) > MOVE.sprint * n * DT + .2 || turned > 1.25) continue;
      const v = e * .8 + n * .012 + turned * .2 + (a === Act.Header ? .12 + Math.abs(h - 1.8) * .35 : a === Act.Volley ? Math.abs(h - .75) * .35 : a === Act.Bicycle ? Math.abs(h - 1.5) * .3 : 0);
      if (v < cost - 1e-9) { cost = v; best.n = n; best.act = a; best.foot = foot; best.aim = aim; }
    }
  }
  p.actA = keepA; return best.n > 0;
}
/** He wants to hit a ball he does not have. Starts the strike when it is time to; true if he has started, or is right to go on waiting. */
export function planStrike(x: Ctx, i: number): boolean {
  const p = x.s.players[i], b = x.s.ball, held = p.bufT <= 0, bit = held ? p.chargeBtn : p.buf; if (b.owner >= 0 || b.superT > 0 || !(bit & KICKS) || (held && bit !== BTN.SHOOT)) return false;
  if (!seek(x, i, bit, held)) return false;
  if (best.n > STRIKE.max[best.act]) { if (!held) p.bufT = Math.max(p.bufT, 2); return true; }               // there will be one, but not yet: the press waits for it
  const ch = held ? p.charge : p.bufC; p.act = best.act; p.actT = CONTACT[best.act] - best.n; p.actDur = STRIKE.dur[best.act]; p.hit = 0; p.react = 1; p.foot = best.foot; p.actA = best.aim; p.buf = bit; p.bufT = best.n + 2; p.bufC = ch; p.charge = ch; return true;
}
/** One tick of a strike under way. */
export function strikeTick(x: Ctx, i: number): void {
  const p = x.s.players[i], b = x.s.ball, n = due(p), btn = p.input.buttons; if (b.owner >= 0 || b.superT > 0) return abort(p);
  if (p.chargeBtn) { if (btn & p.chargeBtn) p.charge = Math.min(1, p.charge + 1 / SHOT.chargeTicks); else p.chargeBtn = 0; p.bufC = p.charge; } p.bufT = n + 2;
  const c = foresee(b, n); stand(p, p.act, p.foot, n, c.x, c.z); const e = miss(p, n), low = p.act === Act.Header ? 1.2 : p.act === Act.Volley ? STRIKE.low - .15 : p.act === Act.Bicycle ? .7 : 0, high = p.act === Act.Header || p.act === Act.Bicycle ? 4 : p.act === Act.Volley ? 1.6 : 1.45;
  if (e > give(n) + STRIKE.slack + .15 || c.y < low || c.y > high) return abort(p);                               // somebody got a toe to it
  if (n > 0) {
    // leave the ground so as to be at the ball's height as it comes, not after it
    const up = p.act === Act.Header ? Math.max(0, c.y - STRIKE.brow) : p.act === Act.Bicycle ? .35 : 0, T = n * DT;
    if (up > .05 && p.y === 0 && .5 * GRAVITY * T * T <= up) p.vy = Math.min(spring(p), up / T + .5 * GRAVITY * T);
    return;
  }
  const bit = p.buf, charge = p.bufC, how = p.act === Act.Bicycle ? 4 : p.act === Act.Header ? 3 : p.act === Act.Volley ? 2 : 1; p.buf = 0; p.bufT = 0; p.charge = 0; p.chargeBtn = 0; p.hit = 1; p.react = 0;
  if (bit === BTN.SHOOT) strikeShot(x, i, Math.max(.3, charge), how); else strikePass(x, i, bit === BTN.LOB, charge, true, p.actA);
}
/** Movement during the wind-up: a few adjusting steps on to the mark, turning into the strike. */
export function strikeSteer(x: Ctx, i: number): void {
  const p = x.s.players[i], n = due(p), c = foresee(x.s.ball, n), g = stand(p, p.act, p.foot, n, c.x, c.z), T = n * DT, wx = (g.x - p.x) / T, wz = (g.z - p.z) / T, v = hyp(wx, wz), k = v > MOVE.sprint ? MOVE.sprint / v : 1;
  const dx = wx * k - p.vx, dz = wz * k - p.vz, dv = hyp(dx, dz), a = STRIKE.acc * DT, q = dv > a ? a / dv : 1; p.vx += dx * q; p.vz += dz * q; p.face = turnTo(p.face, g.f, MOVE.turnHigh * DT);
}
/** What little is still missing at the end, the ball makes up: a nudge on to the foot over the last few ticks, never a swerve. */
export function guide(x: Ctx): void {
  const b = x.s.ball; if (b.owner >= 0 || b.superT > 0) return; let who = -1, n = STRIKE.bend + 1;
  for (let i = 0; i < x.s.players.length; i++) { const p = x.s.players[i]; if (committed(p) && due(p) < n) { n = due(p); who = i; } } if (who < 0 || n < 1) return;
  const p = x.s.players[who], c = foresee(b, n), m = n - 1, f = facing(p, p.act, n), [ahead, out] = spot(p.act), r = p.foot ? out : -out;   // the body has already moved this tick
  const ex = p.x + p.vx * m * DT + cos(f) * ahead - sin(f) * r - c.x, ez = p.z + p.vz * m * DT + sin(f) * ahead + cos(f) * r - c.z, e = hyp(ex, ez); if (e < .01 || e > STRIKE.tol) return;
  const dv = Math.min(e / (n * DT) * .5, STRIKE.nudge); b.vx += ex / e * dv; b.vz += ez / e * dv;
}
