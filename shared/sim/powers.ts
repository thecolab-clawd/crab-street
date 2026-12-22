// Pickups and the nonsense they release.
import { DT, OUTFIELD, PITCH, teamOf } from '../constants.ts';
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
  else if (k === SHEEP) for (let n = 0; n < 3; n++) { const a = rand(s) * Math.PI * 2; s.hazards.push({ kind: k, x: clamp(p.x + cos(a) * 1.4, -14, 14), z: clamp(p.z + sin(a) * 1.4, -7.5, 7.5), vx: cos(a) * POWER.sheepSpeed, vz: sin(a) * POWER.sheepSpeed, t: POWERUPS[k].dur, by: i }); }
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
    for (let i = 0; i < OUTFIELD; i++) { const p = s.players[i]; if (i === h.by || p.act === Act.Fall || p.y > .8 || hyp(p.x - h.x, p.z - h.z) > .5) continue; trip(x, i, h.by, h.kind, POWER.jandalTrip); return false; }
  } else if (h.kind === PAV) {
    for (let i = 0; i < OUTFIELD; i++) {
      const p = s.players[i]; if (p.y > .2 || p.act === Act.Fall || p.act === Act.GetUp || (teamOf(i) === teamOf(h.by) && h.t > POWER.pavLife - (i === h.by ? 90 : 300)) || hyp(p.x - h.x, p.z - h.z) > POWER.pavR || hyp(p.vx, p.vz) < 2.4) continue;
      trip(x, i, h.by, h.kind, 50); h.t -= 380; return h.t > 0;
    }
  } else {
    if (rand(s) < .02) { const a = atan2(h.vz, h.vx) + (rand(s) - .5) * 3, v = POWER.sheepSpeed * lerp(.2, 1.3, rand(s)); h.vx = cos(a) * v; h.vz = sin(a) * v; }
    h.x += h.vx * DT; h.z += h.vz * DT; if (clampBody(h, POWER.sheepR)) { const a = atan2(-h.z, -h.x) + (rand(s) - .5); h.vx = cos(a) * 2; h.vz = sin(a) * 2; }
    for (let i = 0; i < OUTFIELD; i++) {
      const p = s.players[i], dx = p.x - h.x, dz = p.z - h.z, d = hyp(dx, dz) || 1, r = POWER.sheepR + .3; if (d > r || p.y > .7) continue;
      p.x = h.x + dx / d * r; p.z = h.z + dz / d * r; const v = -(p.vx * dx + p.vz * dz) / d; if (v > 5.4 && (p.act === Act.Run || p.act === Act.Trap)) { stumble(p, 20); emit(x, 'hazard', h.by, i, .5, h.kind, p); }
      if (v > 0) { p.vx += dx / d * v; p.vz += dz / d * v; h.vx -= dx / d * v * .4; h.vz -= dz / d * v * .4; }
    }
    if (b.owner < 0 && b.superT <= 0 && b.y < .9) {
      const dx = b.x - h.x, dz = b.z - h.z, d = hyp(dx, dz) || 1, r = POWER.sheepR + .13;
      if (d < r) { b.x = h.x + dx / d * r; b.z = h.z + dz / d * r; collide(b); const v = b.vx * dx / d + b.vz * dz / d; if (v < 0) { b.vx -= 1.4 * v * dx / d; b.vz -= 1.4 * v * dz / d; b.kind = 0; collide(b); emit(x, 'hazard', h.by, -1, .3, h.kind); } }
    }
  }
  return true;
}
