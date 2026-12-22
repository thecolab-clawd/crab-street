// The two Daves. They live inside the simulation, so a predicted save online is the real save.
import { BALL_R, DT, GRAVITY, OUTFIELD, PITCH, TEAM_SIZE, attackDir, isKeeper, teamOf } from '../constants.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN, Phase } from '../types.ts';
import type { PlayerState } from '../types.ts';
import { ease, help } from './assist.ts';
import { LOOK, foresee } from './flight.ts';
import { reward } from './heat.ts';
import { release, touchBall } from './kick.ts';
import { atan2, clamp, cos, exp, gauss, hyp, hyp3, lerp, rand, segDist, sin, st, turnTo } from './math.ts';
import { tickTimers } from './player.ts';
import { evading, stumble } from './skills.ts';
import { emit, levelOf, type Ctx } from './state.ts';
import { committed } from './strike.ts';
import { ASSIST, HEAT, KEEPER, LEVELS, POWER, SEND } from './tune.ts';

const TEA = powerIndex('teabreak');
const set = (p: PlayerState, a: Act, dur: number) => { p.act = a; p.actT = 0; p.actDur = dur; p.hit = 0; };
const threat = { on: false, t: 0, z: 0, y: 0 };
/** Is a free ball about to cross the line, and where will it be when it passes him? He reads the real flight, bend and bounce and all. */
function read(x: Ctx, i: number): typeof threat {
  const b = x.s.ball, p = x.s.players[i], d = -attackDir(teamOf(i)), gx = PITCH.halfL * d; threat.on = false;
  if (b.owner >= 0 || b.vx * d < 5 || (gx - b.x) / b.vx > 1.4 || b.superT > 0 && b.tx * d < 0) return threat;
  let f = foresee(b, 0), k = 0, px = f.x, pz = f.z, py = f.y; if ((p.x - px) * d > 0) while (k < LOOK) { f = foresee(b, ++k); if ((p.x - f.x) * d <= 0 || f.vx * d < 1) break; px = f.x; py = f.y; pz = f.z; }
  let t: number; if ((p.x - f.x) * d > 0) { if (f.vx * d < 1) return threat; const T = (p.x - f.x) / f.vx; t = k * DT + T; threat.z = f.z + f.vz * T; threat.y = Math.max(BALL_R, f.y + f.vy * T - .5 * GRAVITY * T * T); }
  else { const q = f.x === px ? 0 : (p.x - px) / (f.x - px); t = Math.max(0, k - 1 + clamp(q, 0, 1)) * DT; threat.z = pz + (f.z - pz) * clamp(q, 0, 1); threat.y = py + (f.y - py) * clamp(q, 0, 1); }
  const on = Math.max(0, (gx - p.x) / f.vx), zg = threat.z + f.vz * on, yg = threat.y + f.vy * on - .5 * GRAVITY * on * on;
  threat.on = Math.abs(zg) <= PITCH.goalHalfW + .45 && yg <= PITCH.goalH + .5; threat.t = t; return threat;
}
/** Somebody has drawn his leg back. Time to stop walking about and get set. */
function windup(x: Ctx, team: number): boolean {
  const { s } = x, f = (1 - team) * TEAM_SIZE; for (let j = f; j < f + TEAM_SIZE; j++) { const q = s.players[j]; if (q.hit === 0 && (s.ball.owner === j ? q.act === Act.Shoot : committed(q) && q.buf === BTN.SHOOT)) return true; } return false;
}
export function stepKeeper(x: Ctx, i: number): void {
  const { s, c } = x, p = s.players[i], b = s.ball, team = teamOf(i), d = -attackDir(team), gx = d * PITCH.halfL, L = LEVELS[levelOf(c, team)];
  tickTimers(p); p.actT++; const has = b.owner === i, live = s.phase === Phase.Play;
  let wx = 0, wz = 0, acc = 34, face = atan2(b.z - p.z, b.x - p.x);
  if (p.fx === TEA && p.fxT > 0 && p.act === Act.KeeperReady && !has) set(p, Act.KeeperTea, p.fxT);
  switch (p.act) {
    case Act.KeeperTea: if (p.fxT <= 0 || p.fx !== TEA) set(p, Act.KeeperReady, 0); wx = clamp(gx - d * .5 - p.x, -1.5, 1.5); wz = clamp((p.z > 0 ? 1.55 : -1.55) - p.z, -2, 2); face = d > 0 ? Math.PI : 0; break;
    case Act.KeeperCatch:
      if (!has) { set(p, Act.KeeperReady, 0); break; }
      wx = clamp((gx - d * 2 - p.x) * 2, -2, 2); wz = clamp(-p.z, -1.5, 1.5); face = d > 0 ? Math.PI : 0;
      if (p.actT >= KEEPER.hold && live) { const j = outlet(x, i, p.actT >= KEEPER.holdMax); if (j >= 0) { set(p, Act.KeeperThrow, 24); p.react = j; } }
      break;
    case Act.KeeperThrow:
      if (p.actT === 7 && has) toss(x, i, p.react); if (has) face = atan2(s.players[p.react].z - p.z, s.players[p.react].x - p.x);
      if (p.actT >= p.actDur) { set(p, Act.KeeperReady, 0); p.react = 0; } break;
    case Act.KeeperDiveL: case Act.KeeperDiveR: case Act.KeeperJump: {
      acc = 0; const k = p.y > .02 ? 1 : exp(-5 * DT); p.vx *= k; p.vz *= k; face = d > 0 ? Math.PI : 0;
      if (p.actT >= p.actDur) set(p, Act.GetUp, p.act === Act.KeeperJump ? 4 : 16); break;
    }
    case Act.GetUp: case Act.Stumble: case Act.Fall: acc = 8; if (p.actT >= p.actDur) { if (p.act === Act.Fall) set(p, Act.GetUp, 20); else set(p, Act.KeeperReady, 0); } p.react = 0; break;
    case Act.Celebrate: case Act.Dejected: face = p.face; break;
    default: {
      if (p.act !== Act.KeeperReady) set(p, Act.KeeperReady, 0); if (has) { set(p, Act.KeeperCatch, 0); break; }
      // tired arms: nobody plays for ever
      const slow = (1 + clamp((s.clock - KEEPER.tiredAfter) / 3600, 0, 3)) * (1 - ASSIST.keeper * help(c, team)) * (1 + ASSIST.dozy * ease(s, c, team)), th = read(x, i);
      if (th.on && live) {
        p.react++; if (!p.hit) { p.hit = 1; p.actA = clamp(gauss(s) * (L.gkErr + ASSIST.fumble * ease(s, c, team)) * slow * clamp(hyp(b.vx, b.vz) / 20, .3, 1.4), -1.4, 1.4); }
        if (p.react >= L.gkReact * slow || b.superT > 0 && p.react > 3) {
          // one look, one decision: a step if that will do, or a dive in good time to have his hands where the ball is going to be
          const dz = th.z + p.actA - p.z, far = Math.abs(dz), need = Math.max(0, far - KEEPER.arms) / KEEPER.diveSpeed, step = KEEPER.speed * Math.max(0, th.t - .1);
          if (far > KEEPER.stand && far - step > KEEPER.body && th.t < need + KEEPER.early) {
            const T = Math.max(.07, th.t), v = clamp((far - KEEPER.arms * .8) / T, 1.2, KEEPER.diveSpeed) * Math.sign(dz), right = -sin(d > 0 ? Math.PI : 0) + cos(d > 0 ? Math.PI : 0) * dz > 0;
            set(p, right ? Act.KeeperDiveR : Act.KeeperDiveL, KEEPER.diveDur); p.actA = clamp(far / KEEPER.reach, 0, 1); p.vz = v; p.vx *= .3; p.vy = clamp((th.y - .75) / T + .5 * GRAVITY * T, .9, 5); acc = 0; break;
          }
          if (th.y > 1.75 && th.t < .24) { set(p, Act.KeeperJump, 26); p.vy = clamp((th.y - 1.9) / Math.max(.08, th.t) + .5 * GRAVITY * th.t, 2.2, 4.6); p.actA = 1; acc = 0; break; }
          wz = clamp(dz * 9, -KEEPER.speed, KEEPER.speed);
        }
        break;
      }
      p.hit = 0; if (live && windup(x, team)) { p.react = Math.min(p.react + 1, Math.round(L.gkReact * KEEPER.cue)); acc = 26; break; }   // half the reaction is seeing it coming
      p.react = 0;
      const bd = hyp(b.x - gx, b.z), foe = b.owner >= 0 && teamOf(b.owner) !== team, sp = hyp(b.vx, b.vz);
      if (b.owner < 0 && live && b.superT <= 0 && bd < KEEPER.box + 1 && sp < 9 && !(b.target >= 0 && teamOf(b.target) === team && !isKeeper(b.target))) {
        // a loose one in the box is his if he can be first
        const me = hyp(b.x - p.x, b.z - p.z); let first = true; for (let j = 0; j < OUTFIELD; j++) if (hyp(s.players[j].x - b.x, s.players[j].z - b.z) < me - .9 && s.players[j].noBall === 0) first = false;
        if (first && (me > .1)) { const dx = b.x + b.vx * .1 - p.x, dz = b.z + b.vz * .1 - p.z, q = KEEPER.rush / Math.max(.25, hyp(dx, dz)); wx = dx * q; wz = dz * q; break; }
      }
      // on the line from ball to goal centre: further out as the ball gets near enough to close the angle down
      let out = lerp(KEEPER.outFar, KEEPER.out, clamp((bd - 4) / 9, 0, 1)); if (foe && bd < 7 && bd > 2.5) out += .7; if (bd > 17) out = 2.4;
      if (foe && bd < 9 && open(x, team, d)) out = Math.max(out, lerp(1.5, KEEPER.outAlone, .45 + .55 * L.read));   // nobody else is going to stop him
      out = Math.min(out, Math.max(.6, bd - .8));
      const tx = gx + (b.x - gx) / (bd || 1) * out, tz = clamp(b.z / (bd || 1) * out, -1.75, 1.75), ex = tx - p.x, ez = tz - p.z, e = hyp(ex, ez);
      if (e > .06) { const q = Math.min(KEEPER.speed, e * 7) / e; wx = ex * q; wz = ez * q; }
      if (foe && live && p.cool === 0 && !isKeeper(b.owner)) smother(x, i);
    }
  }
  if (acc) { const dx = wx - p.vx, dz = wz - p.vz, dv = hyp(dx, dz), a = acc * DT; if (dv <= a) { p.vx = wx; p.vz = wz; } else { p.vx += dx / dv * a; p.vz += dz / dv * a; } }
  p.face = turnTo(p.face, face, 12 * DT); p.x += p.vx * DT; p.z += p.vz * DT;
  if (p.y > 0 || p.vy > 0) { p.vy -= GRAVITY * DT; p.y += p.vy * DT; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
  // he belongs to the box
  const far = 5; if ((gx - p.x) * d > far) { p.x = gx - d * far; if (p.vx * d < 0) p.vx = 0; } if (Math.abs(p.z) > 5) { p.z = Math.sign(p.z) * 5; }
}
/** Clean through: no defender between the ball and this goal. */
function open(x: Ctx, team: number, d: number): boolean {
  const b = x.s.ball, gx = d * PITCH.halfL; for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) { const q = x.s.players[j]; if ((q.x - b.x) * d > -.2 && q.act !== Act.Fall && segDist(q.x, q.z, b.x, b.z, gx, 0) < 1.5) return false; } return true;
}
/** Ball carried in the hands. */
export function holdBall(x: Ctx, i: number): void {
  const b = x.s.ball, p = x.s.players[i], tx = p.x + cos(p.face) * .38, tz = p.z + sin(p.face) * .38, ty = p.act === Act.KeeperCatch || p.act === Act.KeeperThrow ? 1.1 + p.y : .5;
  b.x += (tx - b.x) * .4; b.y += (ty - b.y) * .4; b.z += (tz - b.z) * .4; b.vx = p.vx; b.vy = 0; b.vz = p.vz; b.sx = b.sy = b.sz = 0;
}
function outlet(x: Ctx, i: number, force: boolean): number {
  const { s } = x, team = teamOf(i), p = s.players[i], d = attackDir(team); let best = -1, bs = force ? -99 : .9;
  for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) {
    const q = s.players[j]; if (q.act === Act.Fall) continue; let open = 4, lane = 2;
    for (let o = (1 - team) * TEAM_SIZE, e = o + TEAM_SIZE; o < e; o++) { const w = s.players[o]; open = Math.min(open, hyp(w.x - q.x, w.z - q.z)); lane = Math.min(lane, segDist(w.x, w.z, p.x, p.z, q.x, q.z)); }
    const v = open * .5 + lane * .7 + (q.x - p.x) * d * .05 + (q.input.buttons & BTN.CALL ? 1.5 : 0) + rand(s) * .4 - (hyp(q.x - p.x, q.z - p.z) < 2.5 ? 1 : 0); if (v > bs) { bs = v; best = j; }
  }
  return best;
}
function toss(x: Ctx, i: number, j: number): void {
  const { s } = x, p = s.players[i], b = s.ball, q = s.players[j], T0 = .62 + hyp(q.x - p.x, q.z - p.z) * .034, tx = clamp(q.x + q.vx * T0 * .8, -14, 14), tz = clamp(q.z + q.vz * T0 * .8, -7.6, 7.6);
  let lane = 9; for (let o = (1 - teamOf(i)) * TEAM_SIZE, e = o + TEAM_SIZE; o < e; o++) lane = Math.min(lane, segDist(s.players[o].x, s.players[o].z, p.x, p.z, tx, tz));
  release(x, i, 1, 30); b.target = j; b.tx = tx; b.tz = tz; b.ty = .3; const dx = tx - b.x, dz = tz - b.z, D = hyp(dx, dz) || 1;
  if (lane > 1.2) { const v = 7 + D * .42; b.vx = dx / D * v; b.vz = dz / D * v; b.vy = -1; } else { b.vx = dx / T0; b.vz = dz / T0; b.vy = (.5 - b.y + .5 * GRAVITY * T0 * T0) / T0; }
  emit(x, 'pass', i, j, .4);
}
function smother(x: Ctx, i: number): void {
  const { s } = x, p = s.players[i], b = s.ball, o = b.owner, q = s.players[o], r = hyp(b.x - p.x, b.z - p.z); if (r > .85 || b.y > 1) return;
  p.cool = 34; const L = LEVELS[levelOf(x.c, teamOf(i))];
  if (evading(x, o) || rand(s) > .42 + .25 * L.read - .1 * st(x.c.lineup[o].stats.skill)) { if (evading(x, o)) stumble(p, 26); return; }
  q.noBall = 26; q.combo = 0; stumble(q, 14); take(x, i, .4); s.stats[i].saves++;
}
function take(x: Ctx, i: number, v: number): void {
  const b = x.s.ball, p = x.s.players[i]; touchBall(x, i); b.owner = i; b.target = -1; b.kind = 0; b.superT = 0; b.legs = -1; set(p, Act.KeeperCatch, 0); p.react = 0; p.vx *= .3; p.vz *= .3; emit(x, 'catch', i, -1, v);
}
const isDive = (a: Act) => a === Act.KeeperDiveL || a === Act.KeeperDiveR;
/** How far the ball is from anything of his that could stop it, with his body at (x,y,z). Zero or less is a touch. */
function short(p: PlayerState, d: number, x: number, y: number, z: number, bx: number, by: number, bz: number): number {
  if (isDive(p.act)) { const dir = Math.sign(p.vz) || (p.act === Act.KeeperDiveR ? -d : d), u = clamp((bz - z) * dir, -.5, .85), cy = y + .45 + Math.max(0, u) * .35; return hyp3(bx - x, by - clamp(by, cy - .3, cy + .3 + Math.min(.35, y * .7)), bz - z - dir * u) - KEEPER.hands - BALL_R; }
  const top = y + (p.act === Act.KeeperJump ? 2.35 : 1.95), arm = p.act === Act.KeeperReady && p.react >= 5 ? KEEPER.arm : 0, side = Math.max(0, Math.abs(bz - z) - arm); return hyp3(bx - x, by - clamp(by, 0, top), side) - KEEPER.body - BALL_R;
}
/** The save he is about to make, if he is: when, how high, and with which hand. Same rule as the real contact, a few ticks ahead. */
export function keeperPlan(x: Ctx, i: number): void {
  const { s } = x, p = s.players[i], b = s.ball, d = -attackDir(teamOf(i)); p.meetT = 0; if (b.owner >= 0 || b.superT > 0 || p.act === Act.KeeperTea || p.act === Act.Fall || p.act === Act.Stumble || p.act === Act.KeeperThrow || p.act === Act.KeeperCatch || b.legs === i || b.vx * d < 1 || hyp(b.x - p.x, b.z - p.z) > 9) return;
  let y = p.y, vy = p.vy, bx = b.x, by = b.y, bz = b.z;
  for (let k = 1; k <= KEEPER.ahead; k++) {
    if (y > 0 || vy > 0) { vy -= GRAVITY * DT; y = Math.max(0, y + vy * DT); if (y === 0) vy = 0; } const c = foresee(b, k), x1 = p.x + p.vx * DT * k, z1 = p.z + p.vz * DT * k; if (k > p.noBall) for (let q = 1; q <= 2; q++) if (short(p, d, x1, y, z1, lerp(bx, c.x, q / 2), lerp(by, c.y, q / 2), lerp(bz, c.z, q / 2)) <= 0) {
      p.meetT = k; p.meetY = c.y; p.meetFoot = Math.abs(c.z - z1) < .2 ? 2 : (c.z - z1) * d < 0 ? 1 : 0; return; }
    bx = c.x; by = c.y; bz = c.z;
  }
}
/** Hands, body and feet against a free ball. */
export function keeperMeets(x: Ctx, i: number, px: number, py: number, pz: number): void {
  const { s } = x, p = s.players[i], b = s.ball; if (b.owner >= 0 || p.noBall > 0 || p.act === Act.KeeperTea || p.act === Act.Fall || p.act === Act.Stumble || p.act === Act.KeeperThrow) return;
  const team = teamOf(i), d = -attackDir(team), diving = isDive(p.act), dir = Math.sign(p.vz) || (p.act === Act.KeeperDiveR ? -d : d), n = 4; let best = 9;
  for (let k = 1; k <= n; k++) { const t = k / n; best = Math.min(best, short(p, d, p.x, p.y, p.z, lerp(px, b.x, t), lerp(py, b.y, t), lerp(pz, b.z, t))); }
  if (best > 0) return;
  const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz), by = b.last, foe = by < 0 || teamOf(by) !== team, goalward = b.vx * d > 3;
  if (b.legs === i) return;
  if (b.superT > 0) {
    b.legs = i; if (teamOf(b.superBy) === team) return;
    if (rand(s) > SEND.save) { stumble(p, 50); p.act = Act.Fall; p.vx = d * 3; p.vy = 2.5; emit(x, 'fall', i, b.superBy, 1, -1, p); return; }
    b.superT = 0;
  } else if (goalward && foe && rand(s) < (sp > POWER.heavy ? POWER.heavySlip : KEEPER.slip * clamp((sp - 12) / 8, 0, 2) * (diving ? 1.4 : 1))) { b.legs = i; b.vx *= .8; b.vz *= .9; return; }   // through his hands
  if (goalward && foe && sp > 6) { s.stats[i].saves++; reward(x, i, HEAT.save); emit(x, 'save', i, by, clamp(sp / 28, .1, 1)); }
  const easy = clamp((KEEPER.catchSpeed - sp) / 8, 0, 1) * (diving ? .75 : 1); if (sp < 7 || rand(s) < easy) return take(x, i, clamp(sp / 25, .1, 1));
  touchBall(x, i); b.kind = 0; b.target = -1; b.legs = i; const side = Math.sign(diving ? dir : b.z - p.z) || 1;
  b.vx = -d * lerp(2.5, 6.5, rand(s)); b.vz = side * lerp(3.5, 7.5, rand(s)); b.vy = lerp(1.5, 4.5, rand(s)); b.sx = b.sy = b.sz = 0; p.noBall = diving ? 14 : 7;
}
