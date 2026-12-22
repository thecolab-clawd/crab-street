// Pickups and the nonsense they release.
import { DT, OUTFIELD, PITCH, PLAYER_R, attackDir, teamOf } from '../constants.ts';
import { POWERUPS, powerIndex } from '../content/powerups.ts';
import { Act, Phase } from '../types.ts';
import { clampBody, collide } from './ball.ts';
import { askYaw, cancelSend } from './kick.ts';
import { atan2, clamp, cos, hyp, lerp, rand, sin } from './math.ts';
import { fall, stumble } from './skills.ts';
import { emit, type Ctx } from './state.ts';
import { POWER } from './tune.ts';

const JANDAL = powerIndex('jandal'), PAV = powerIndex('pavlova'), SHEEP = powerIndex('sheep'), TEA = powerIndex('teabreak');

export function usePower(x: Ctx, i: number): void {
  const { s } = x, p = s.players[i], k = p.held; p.held = -1; emit(x, 'power', i, -1, 1, k, p);
  if (k === JANDAL) { const a = askYaw(p); s.hazards.push({ kind: k, x: p.x + cos(a) * .6, z: p.z + sin(a) * .6, vx: cos(a) * POWER.jandalSpeed, vz: sin(a) * POWER.jandalSpeed, t: POWER.jandalLife, by: i }); }
  else if (k === PAV) s.hazards.push({ kind: k, x: p.x - cos(p.face) * .9, z: p.z - sin(p.face) * .9, vx: 0, vz: 0, t: POWER.pavLife, by: i });
  else if (k === SHEEP) {     // let out across the road in front of whoever is coming with the ball
    const b = s.ball, own = -attackDir(teamOf(i)), foe = b.owner >= 0 && b.owner < OUTFIELD && teamOf(b.owner) !== teamOf(i), ax = clamp((foe ? b.x : p.x) + own * (foe ? 2.8 : 1.4), -13, 13), az = clamp(foe ? b.z + b.vz * .3 : p.z, -5.5, 5.5);
    for (let n = 0; n < 3; n++) s.hazards.push({ kind: k, x: ax + (rand(s) - .5), z: az + (n - 1) * 1.3, vx: 0, vz: (n - 1) * .5, t: POWER.sheepLife, by: i });
  }
  else if (k === TEA) {
    const g = OUTFIELD + 1 - teamOf(i), q = s.players[g]; q.fx = k; q.fxT = POWER.tea;   // a short one: long enough to notice and shoot, not long enough to camp in front of
    // with the ball in his hands he finishes the job first; the kettle takes over on his next idle tick
    emit(x, 'tea', g, i, 1, k, q);
  } else { p.fx = k; p.fxT = POWERUPS[k].dur; }
}

export function tickPowers(x: Ctx): void {
  const { s, c } = x, b = s.ball;
  if (c.powerups) for (let n = 0; n < s.pickups.length; n++) {
    const u = s.pickups[n];
    if (--u.t <= 0) {
      if (u.kind >= 0) { u.kind = -1; u.t = POWER.gapMin + Math.floor(rand(s) * POWER.gapRand); }
      else { // mirror-fair: near the halfway line, one each side of the pitch
        u.kind = Math.floor(rand(s) * POWERUPS.length); if (u.kind === TEA && rand(s) < .5) u.kind = Math.floor(rand(s) * POWERUPS.length);   // worth three of anything else, so half as common
        u.x = lerp(-5, 5, rand(s)); u.z = (n % 2 ? 1 : -1) * lerp(1.5, PITCH.halfW - 1.6, rand(s)); u.t = POWER.life;
      }
    } else if (u.kind >= 0) for (let q = 0; q < OUTFIELD; q++) {
      const i = s.tick & 1 ? q : OUTFIELD - 1 - q, p = s.players[i]; if (p.held >= 0 || p.act === Act.Fall || hyp(p.x - u.x, p.z - u.z) > POWER.radius) continue;
      p.held = u.kind; emit(x, 'pickup', i, -1, 1, u.kind, { x: u.x, y: .5, z: u.z }); u.kind = -1; u.t = POWER.gapMin + Math.floor(rand(s) * POWER.gapRand); break;
    }
  }
  for (let n = s.hazards.length - 1; n >= 0; n--) { if (!tickHazard(x, n)) s.hazards.splice(n, 1); }
  if (s.phase === Phase.Play && b.owner < 0 && b.superT <= 0) for (let i = 0; i < OUTFIELD; i++) {        // the wire
    const p = s.players[i]; if (p.fx !== powerIndex('magnet') || p.noBall > 0 || b.target >= 0 && teamOf(b.target) === teamOf(i) && b.target !== i) continue;
    const dx = p.x - b.x, dz = p.z - b.z, d = hyp(dx, dz); if (d > POWER.magnetR || d < .1) continue;
    const f = POWER.magnetPull * (1 - d / POWER.magnetR * .6) * DT; b.vx += dx / d * f; b.vz += dz / d * f;
  }
}
function trip(x: Ctx, i: number, by: number, kind: number, ticks: number): void {
  const { s } = x, p = s.players[i]; if (p.act === Act.FullSend) cancelSend(x, i);
  if (s.ball.owner === i) { s.ball.owner = -1; s.ball.kind = 0; s.ball.target = -1; s.ball.legs = -1; }
  fall(p, ticks); emit(x, 'hazard', by, i, 1, kind, p); emit(x, 'fall', i, by, .8, -1, p);
}
/** False when it is finished. */
function tickHazard(x: Ctx, n: number): boolean {
  const { s } = x, h = s.hazards[n], b = s.ball; if (--h.t <= 0) return false;
  if (h.kind === JANDAL) {
    const px = h.x, pz = h.z; h.x += h.vx * DT; h.z += h.vz * DT; if (clampBody(h, .15) && hyp(h.x - px, h.z - pz) < .15) return false;
    for (let i = 0; i < OUTFIELD; i++) { const p = s.players[i]; if (i === h.by || p.act === Act.Fall || p.y > .8 || hyp(p.x - h.x, p.z - h.z) > .36) continue; trip(x, i, h.by, h.kind, POWER.jandalTrip); return false; }
  } else if (h.kind === PAV) {
    for (let i = 0; i < OUTFIELD; i++) {
      const p = s.players[i]; if (p.y > .2 || p.act === Act.Fall || p.act === Act.GetUp || (teamOf(i) === teamOf(h.by) && h.t > POWER.pavLife - (i === h.by ? 120 : 700)) || hyp(p.x - h.x, p.z - h.z) > POWER.pavR || hyp(p.vx, p.vz) < 2.4) continue;
      trip(x, i, h.by, h.kind, 50); h.t -= 380; return h.t > 0;
    }
  } else herd(x, n);
  return true;
}
/** Sheep have no plan, but they are nosy: they come and stand in front of whoever is bringing the ball, if he is not one of those who let them out. */
function herd(x: Ctx, n: number): void {
  const { s } = x, h = s.hazards[n], b = s.ball, o = b.owner, side = teamOf(h.by), nosy = o >= 0 && o < OUTFIELD && teamOf(o) !== side; let wx = h.vx, wz = h.vz;
  if (nosy) {
    const p = s.players[o], v = hyp(p.vx, p.vz), a = v > 1.5 ? atan2(p.vz, p.vx) : p.face, wide = (n % 3 - 1) * .95, tx = p.x + cos(a) * 1.9 - sin(a) * wide, tz = p.z + sin(a) * 1.9 + cos(a) * wide, dx = tx - h.x, dz = tz - h.z, d = hyp(dx, dz) || 1, q = POWER.sheepTrot * clamp(d / .8, 0, 1); wx = dx / d * q; wz = dz / d * q;
  } else if (rand(s) < .02) { const a = atan2(h.vz, h.vx) + (rand(s) - .5) * 3, v = POWER.sheepSpeed * lerp(0, 1.1, rand(s)); h.vx = wx = cos(a) * v; h.vz = wz = sin(a) * v; }
  const dx = wx - h.vx, dz = wz - h.vz, dv = hyp(dx, dz), a = POWER.sheepAcc * DT, k = dv > a ? a / dv : 1; h.vx += dx * k; h.vz += dz * k;
  for (let m = 0; m < s.hazards.length; m++) { const g = s.hazards[m]; if (m === n || g.kind !== h.kind) continue; const ex = h.x - g.x, ez = h.z - g.z, e = hyp(ex, ez); if (e < .9 && e > .01) { h.vx += ex / e * (.9 - e) * .6; h.vz += ez / e * (.9 - e) * .6; } }   // a flock, not a pile
  h.x += h.vx * DT; h.z += h.vz * DT; if (clampBody(h, POWER.sheepR)) { const c = atan2(-h.z, -h.x) + (rand(s) - .5); h.vx = cos(c) * 1.5; h.vz = sin(c) * 1.5; }
  for (let i = 0; i < OUTFIELD; i++) {
    const p = s.players[i], ex = p.x - h.x, ez = p.z - h.z, d = hyp(ex, ez) || 1, r = POWER.sheepR + .3; if (d > r || p.y > .7) continue; const nx = ex / d, nz = ez / d, v = -(p.vx * nx + p.vz * nz);
    if (teamOf(i) === side) { h.x = p.x - nx * r; h.z = p.z - nz * r; if (v > 0) { h.vx -= nx * v * .5; h.vz -= nz * v * .5; } clampBody(h, POWER.sheepR); continue; }   // they shuffle out of the way of the hand that feeds them
    p.x = h.x + nx * r; p.z = h.z + nz * r; clampBody(p, PLAYER_R); if (v <= 0) continue;
    // run into one and it is you who comes off worse. The sheep bounces a yard and goes on chewing
    if (v > POWER.sheepTrip && (p.act === Act.Run || p.act === Act.Trap)) { stumble(p, 22); emit(x, 'hazard', h.by, i, .5, h.kind, p); }
    p.vx += nx * v * 1.1; p.vz += nz * v * 1.1; h.vx -= nx * v * .55; h.vz -= nz * v * .55;
  }
  const p = o >= 0 ? s.players[o] : null; if (b.superT > 0 || b.y > .9 || (o >= 0 && (!nosy || p!.act === Act.Skill))) return;
  const ex = b.x - h.x, ez = b.z - h.z, d = hyp(ex, ez) || 1, r = POWER.sheepR + .13; if (d >= r) return;
  b.x = h.x + ex / d * r; b.z = h.z + ez / d * r; const v = b.vx * ex / d + b.vz * ez / d; if (v >= 0) { collide(b); return; }
  h.vx += ex / d * v * .12; h.vz += ez / d * v * .12; b.vx -= 1.4 * v * ex / d; b.vz -= 1.4 * v * ez / d; b.kind = 0; collide(b); emit(x, 'hazard', h.by, -1, .3, h.kind);
  if (p) { b.owner = -1; b.target = -1; b.legs = -1; p.noBall = Math.max(p.noBall, 12); p.touch = 0; }            // dribbled straight into a sheep
}
