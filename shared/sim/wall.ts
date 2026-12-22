// Kick-off-the-boards: run at the wall with the ball, press SKILL, and go up and along it while the ball comes back to you.
import { BALL_R, DT, PITCH, attackDir, teamOf } from '../constants.ts';
import { Act } from '../types.ts';
import type { PlayerState } from '../types.ts';
import { collide } from './ball.ts';
import { reward } from './heat.ts';
import { angDiff, atan2, clamp, cos, hyp, lerp, sin, smooth, st, turnTo } from './math.ts';
import { emit, type Ctx } from './state.ts';
import { HEAT, MOVE, WALL } from './tune.ts';

const side = { d: 9, x: 0, z: 0 };
/** Nearest stretch of boards: distance from it and the way it faces outwards. Goal mouths do not count. */
export function boards(px: number, pz: number): typeof side {
  const sx = px < 0 ? -1 : 1, sz = pz < 0 ? -1 : 1, x = px * sx, z = pz * sz, cx = PITCH.halfL - PITCH.cornerR, cz = PITCH.halfW - PITCH.cornerR;
  if (x > cx && z > cz) { const dx = x - cx, dz = z - cz, d = hyp(dx, dz) || 1; side.d = PITCH.cornerR - d; side.x = sx * dx / d; side.z = sz * dz / d; return side; }
  const dl = PITCH.halfL - x, dw = PITCH.halfW - z; if (dw <= dl || z < PITCH.goalHalfW + 1) { side.d = dw; side.x = 0; side.z = sz; } else { side.d = dl; side.x = sx; side.z = 0; } return side;
}
/** Close, moving, leaning into it, and not asking for some other trick. */
export function wantsWall(p: PlayerState): boolean {
  const w = boards(p.x, p.z), n = p.input; if (w.d > WALL.near || hyp(p.vx, p.vz) < 2.6 || n.mx * w.x + n.mz * w.z < .45) return false;
  return hyp(n.ax, n.az) < .35 || n.ax * w.x + n.az * w.z > .6;
}
export function startWall(x: Ctx, i: number): void {
  const p = x.s.players[i], w = boards(p.x, p.z), tx = -w.z, tz = w.x, along = p.vx * tx + p.vz * tz, dir = Math.abs(along) > .8 ? Math.sign(along) : Math.sign(tx * attackDir(teamOf(i))) || 1;
  p.act = Act.WallRun; p.actT = 0; p.actDur = WALL.dur; p.actA = atan2(tz * dir, tx * dir); p.hit = 0; p.charge = 0; p.chargeBtn = 0; p.vy = WALL.hop; p.foot = angDiff(p.actA, atan2(w.z, w.x)) > 0 ? 1 : 0; // the foot on the wall side
}
export function wallBody(x: Ctx, i: number): void {
  const p = x.s.players[i], w = boards(p.x, p.z), t = p.actT / p.actDur, v = WALL.speed * (1 + MOVE.paceScale * st(x.c.lineup[i].stats.pace)), out = t < .5 ? clamp((w.d - .45) * 7, -2, 5.5) : -2.6;
  // follow the boards round a corner
  const tx = -w.z, tz = w.x, k = tx * cos(p.actA) + tz * sin(p.actA) < 0 ? -1 : 1; p.actA = atan2(tz * k, tx * k);
  const wx = tx * k * v + w.x * out, wz = tz * k * v + w.z * out; p.vx += (wx - p.vx) * .24; p.vz += (wz - p.vz) * .24; p.face = turnTo(p.face, p.actA, .3);
}
export function wallBall(x: Ctx, i: number): void {
  const p = x.s.players[i], b = x.s.ball, w = boards(p.x, p.z), t = p.actT / p.actDur, c = cos(p.actA), s = sin(p.actA), away = clamp(w.d - BALL_R, 0, WALL.near), u = t < .3 ? smooth(t / .3) : 1 - smooth((t - .3) / .6), ahead = lerp(.55, 1, u);
  const nx = p.x + p.vx * DT + c * ahead + w.x * away * u, nz = p.z + p.vz * DT + s * ahead + w.z * away * u, ny = BALL_R + .55 * u, g = clamp(p.actT / 5, .3, 1), ox = b.x, oy = b.y, oz = b.z;
  b.x += (nx - b.x) * g; b.y += (ny - b.y) * g; b.z += (nz - b.z) * g; collide(b); b.vx = (b.x - ox) / DT; b.vy = (b.y - oy) / DT; b.vz = (b.z - oz) / DT; b.sz = -b.vx / BALL_R; b.sx = b.vz / BALL_R; b.sy = 0;
  if (!p.hit && t >= .3) { p.hit = 1; emit(x, 'wall', i, -1, .35); }
}
export function wallTick(x: Ctx, i: number): void {
  const p = x.s.players[i], own = x.s.ball.owner === i; if (own && p.actT < p.actDur && boards(p.x, p.z).d < WALL.near + .5) return;   // over, or out of wall: the goal mouth has none
  p.act = Act.Run; p.actT = p.actDur = 0; p.hit = 0; p.cool = 8; p.touch = 4; if (!own) return;
  p.combo = p.comboT > 0 ? Math.min(p.combo + 1, 20) : 1; p.comboT = HEAT.comboTicks; p.burst = Math.max(p.burst, WALL.burst); x.s.stats[i].tricks++; reward(x, i, HEAT.wallrun / p.combo); emit(x, 'wallpass', i, i, .6);
}
