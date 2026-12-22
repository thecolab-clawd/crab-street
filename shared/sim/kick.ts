// Everything that sends the ball somewhere on purpose: passes, lobs, wall passes, shots and FULL SEND.
import { BALL_R, DT, GRAVITY, HEAT_MAX, OUTFIELD, PITCH, TEAM_SIZE, attackDir, isKeeper, teamOf } from '../constants.ts';

import { SUPERS, powerIndex } from '../content/powerups.ts';
import { Act, BTN } from '../types.ts';
import type { PlayerState } from '../types.ts';
import { aided } from './assist.ts';
import { addHeat, reward } from './heat.ts';
import { angDiff, atan2, clamp, cos, gauss, hyp, lerp, rand, segDist, sin, st, tan } from './math.ts';
import { emit, type Ctx } from './state.ts';
import { ASSIST, HEAT, PASS, SEND, SHOT } from './tune.ts';

const GUMBOOT = powerIndex('gumboot');
export function touchBall(x: Ctx, i: number): void { const b = x.s.ball; if (b.last !== i) { b.prev = b.last; b.last = i; } }
/** The ball leaves someone's control as the start of a new flight. */
export function release(x: Ctx, i: number, kind: number, noBall: number): void {
  const b = x.s.ball; touchBall(x, i); b.owner = -1; b.kind = kind; b.target = -1; b.legs = -1; b.wall = 600; b.superT = 0; b.superBy = -1; b.flight = 0;
  x.s.players[i].noBall = noBall;
}
/** Direction a kick is asked to go: aim stick, else move stick, else facing. */
export function askYaw(p: PlayerState): number {
  const n = p.input; if (hyp(n.ax, n.az) > .45) return atan2(n.az, n.ax);
  return hyp(n.mx, n.mz) > .25 ? atan2(n.mz, n.mx) : p.face;
}

const pick = { j: -1, x: 0, z: 0, bank: false };
/** Who the kicker means, and where to put the ball for them. The stick decides; distance and traffic only break ties. */
export function passTarget(x: Ctx, i: number, yaw: number, lob: boolean, charge: number): typeof pick {
  const { s } = x, p = s.players[i], b = s.ball, team = teamOf(i); let best = 9; pick.j = -1; pick.bank = false;
  const speed = lob ? 9 : lerp(9, 14, charge), wz = PITCH.halfW - BALL_R;
  const consider = (j: number, extra: number) => {
    const q = s.players[j]; if (q.act === Act.Fall || q.act === Act.KeeperTea) return;
    const d0 = hyp(q.x - b.x, q.z - b.z), t = lob ? (.74 + d0 * .034 + charge * .14) * .66 : clamp(d0 / speed, 0, 1.4) * PASS.lead;   // a lob hangs: lead him by the time it is really up there, less a little for him slowing to meet it
    let tx = clamp(q.x + q.vx * t, -PITCH.halfL + 1, PITCH.halfL - 1), tz = clamp(q.z + q.vz * t, -PITCH.halfW + .8, PITCH.halfW - .8);
    if (!lob && !isKeeper(j) && d0 > 3) {                          // into the space he is running at, or that he could be: never at his heels, and not where one of theirs is standing
      const v = hyp(q.vx, q.vz), go = v > 1.2, far = Math.min(PASS.through, d0 * .16), hx = go ? q.vx / v : attackDir(team), hz = go ? q.vz / v : 0, ux = tx + hx * far, uz = tz + hz * far; let room = Math.abs(ux) < PITCH.halfL - 1.2 && Math.abs(uz) < PITCH.halfW - .9;
      for (let o = (1 - team) * TEAM_SIZE, e = o + TEAM_SIZE; room && o < e; o++) { const w = s.players[o]; if (hyp(w.x - ux, w.z - uz) < 1.9 || segDist(w.x, w.z, b.x, b.z, ux, uz) < .9) room = false; } if (room) { tx = ux; tz = uz; }
    }
    const d = hyp(tx - b.x, tz - b.z), call = q.input.buttons & BTN.CALL ? .3 : 0;
    let traffic = 0, bankTraffic = 0;
    for (let o = (1 - team) * TEAM_SIZE, e = o + TEAM_SIZE; o < e; o++) {
      const w = s.players[o]; if (!lob && segDist(w.x, w.z, b.x, b.z, tx, tz) < .7) traffic = .2;
    }
    const a = Math.abs(angDiff(yaw, atan2(tz - b.z, tx - b.x)));
    const cost = a + d * .012 + traffic + extra - call + (d < 1.8 ? .3 : 0);
    if (a < PASS.cone && cost < best) { best = cost; pick.j = j; pick.x = tx; pick.z = tz; pick.bank = false; }
    if (lob || extra) return;
    for (const w of [wz, -wz]) {                       // off the wall: aim at the mirror image
      const mz = 2 * w - tz, a2 = Math.abs(angDiff(yaw, atan2(mz - b.z, tx - b.x))), l = hyp(tx - b.x, mz - b.z);
      const c2 = a2 * 1.25 + l * .014 + bankTraffic + .3 - call; if (a2 < .5 && l < 17 && c2 < best) { best = c2; pick.j = j; pick.x = tx; pick.z = mz; pick.bank = true; }
    }
  };
  for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (j !== i) consider(j, 0);
  if (!isKeeper(i)) consider(OUTFIELD + team, .45);
  if (pick.j < 0) { const d = (lob ? 6 : 7) + charge * 9; pick.x = b.x + cos(yaw) * d; pick.z = b.z + sin(yaw) * d; }
  return pick;
}

export function strikePass(x: Ctx, i: number, lob: boolean, charge: number, first: boolean, yaw = askYaw(x.s.players[i])): void {
  const { s, c } = x, p = s.players[i], b = s.ball, t = passTarget(x, i, yaw, lob, charge), j = t.j, bank = t.bank;
  const dx = t.x - b.x, dz = t.z - b.z, d = Math.max(.5, hyp(dx, dz)), straight = atan2(dz, dx), stat = st(c.lineup[i].stats.pass);
  // the assist finds the man, the stick still bends the ball towards the side it points at
  let dir = straight + (j >= 0 && !bank ? clamp(angDiff(straight, yaw) * PASS.stickPull, -PASS.maxPull, PASS.maxPull) : 0);
  dir += gauss(s) * PASS.err * (1 - stat * .7) * (first ? 1.5 : 1) * (1 - ASSIST.aim * aided(s, c, i));
  release(x, i, 1, 14); b.target = j; b.tx = b.x + cos(dir) * d; b.tz = b.z + sin(dir) * d; b.ty = .3;
  if (bank) { const w = Math.sign(t.z) * (PITCH.halfW - BALL_R); b.tz = 2 * w - b.tz; }
  b.tx = clamp(b.tx, -PITCH.halfL, PITCH.halfL); b.tz = clamp(b.tz, -PITCH.halfW, PITCH.halfW);
  if (lob) {
    const far = Math.max(d, 2.5 + charge * 11), T = .74 + far * .034 + charge * .14;   // charge lifts and carries it further
    const vh = (j >= 0 ? d : far) / T * 1.03, y1 = j >= 0 && d > 4 ? (Math.abs(attackDir(teamOf(i)) * PITCH.halfL - t.x) < 9.5 ? 1.25 : .8) : .35;
    b.vx = cos(dir) * vh; b.vz = sin(dir) * vh; b.vy = (y1 - b.y + .5 * GRAVITY * T * T) / T + .2;
    b.sx = -sin(dir) * 9; b.sz = cos(dir) * 9; b.sy = 0;                     // backspin, so it sits up
    emit(x, 'lob', i, j, clamp(d / 15, 0, 1));
  } else {
    const arr = lerp(PASS.arrive, PASS.arriveHard, charge);
    const v = clamp((arr + .33 * d + 1.15 * d / (arr + .16 * d)) * (bank ? 1.3 : 1), PASS.minSpeed, PASS.maxSpeed);
    b.vx = cos(dir) * v; b.vz = sin(dir) * v; b.vy = b.y > .5 ? clamp((BALL_R - b.y + .5 * GRAVITY * .3 * .3) / .3, -4, 1) : 0; b.sx = b.sy = b.sz = 0;
    emit(x, 'pass', i, j, clamp(v / PASS.maxSpeed, 0, 1));
  }
  p.actA = dir;
}

/** Nearest defender pressure, 0 none .. 1 on top of you. */
export function pressure(x: Ctx, i: number): number {
  const p = x.s.players[i]; let m = 9; const o = (1 - teamOf(i)) * TEAM_SIZE;
  for (let j = o; j < o + TEAM_SIZE; j++) m = Math.min(m, hyp(x.s.players[j].x - p.x, x.s.players[j].z - p.z));
  return clamp((2.2 - m) / 1.4, 0, 1);
}

/** How: 0 off the ground with a run-up, 1 first time, 2 volley, 3 header, 4 bicycle. */
export function strikeShot(x: Ctx, i: number, charge: number, how: number): void {
  const { s, c } = x, p = s.players[i], b = s.ball, n = p.input, team = teamOf(i), d = attackDir(team), L = c.lineup[i].stats;
  const gx = d * PITCH.halfL, dist = Math.max(1, Math.abs(gx - b.x)), k = s.players[OUTFIELD + 1 - team];
  if (n.mx * d < -.55 && b.x * d < 2) return clearance(x, i, charge);
  // placement: stick sideways picks the corner; no stick goes where the body points, nudged away from the keeper
  let tz: number;
  if (Math.abs(n.mz) > .22) tz = clamp(n.mz * 1.25, -1, 1) * SHOT.place;
  else { const f = b.z + tan(clamp(angDiff(d > 0 ? 0 : Math.PI, p.face) * d, -1.2, 1.2)) * dist; tz = Math.abs(f) < 1.7 ? f : (k.z > 0 ? -1 : 1) * 1.05; }
  const kind = aided(s, c, i); if (kind > 0 && Math.abs(tz - k.z) < .9 && Math.abs(n.mz) < .75) tz = lerp(tz, (Math.abs(n.mz) > .3 ? Math.sign(n.mz) : k.z > tz ? -1 : 1) * 1.3, ASSIST.corner * kind);   // straight at Dave is seldom what anyone meant
  const sprinting = (n.buttons & BTN.SPRINT) !== 0, finesse = (n.buttons & BTN.CLOSE) !== 0;
  let ty = sprinting ? .3 : .3 + charge * charge * 1.35;
  const over = Math.max(0, charge - .9) * 10 * (1 - .6 * kind);                       // hanging on too long lifts it
  let v = lerp(SHOT.min, SHOT.max, charge) * (1 + SHOT.statSpeed * st(L.shot));
  v *= finesse ? SHOT.finesseSpeed : sprinting ? SHOT.driven : 1; v *= [1, SHOT.first, SHOT.volley, SHOT.header, SHOT.bicycle][how];
  if (p.fx === GUMBOOT) { v *= SHOT.gumboot; p.fx = -1; p.fxT = 0; emit(x, 'power', i, -1, 1, GUMBOOT); }
  const aim0 = atan2(tz - b.z, gx - b.x), turn = Math.max(0, Math.abs(angDiff(p.face, aim0)) - .8);
  let err = SHOT.err * (1 - st(L.shot) * .6) + SHOT.errOver * over * .5 + SHOT.errRun * clamp((hyp(p.vx, p.vz) - 5) / 3, 0, 1) + (how === 4 ? 0 : SHOT.errTurn * turn) + SHOT.errPress * pressure(x, i);
  err *= [1, 1.3, 2.2, 2.6, 2.7][how] * (finesse ? .75 : 1) * (1 - ASSIST.aim * kind);
  if (turn > 1.2 && how === 0) v *= .8;
  ty += over * .35 + Math.abs(gauss(s)) * err * dist * .5;
  // curl: aim stick bends it that way; finesse bends round to the far corner by itself
  let bend = Math.abs(n.az) > .3 ? n.az * SHOT.curl : 0;
  if (finesse) bend = (bend || Math.sign(tz - b.z || 1)) * 1; if (finesse) bend = Math.sign(bend) * SHOT.finesse;
  const D = hyp(gx - b.x, tz - b.z), T = Math.max(.1, D / (v * .96)), z0 = tz - .5 * bend * T * T;
  const dir = atan2(z0 - b.z, gx - b.x) + gauss(s) * err;
  release(x, i, 2, 16);
  b.vx = cos(dir) * v; b.vz = sin(dir) * v; b.vy = (Math.max(BALL_R, ty) - b.y + .5 * GRAVITY * T * T) / T;
  if (sprinting && b.y < .3) b.vy = Math.min(b.vy, 1.5);
  b.sy = clamp(-bend * d / (.0105 * v), -90, 90); b.sx = 0; b.sz = -cos(dir) * 14; // a_z = -m * sy * vx
  b.tx = gx; b.ty = ty; b.tz = tz; p.actA = dir;
  s.stats[i].shots++;
  emit(x, 'shot', i, -1, clamp(v / 30, 0, 1), how);
  if (how >= 2) reward(x, i, how === 2 ? HEAT.volley : how === 3 ? HEAT.header : HEAT.bicycle);
}
function clearance(x: Ctx, i: number, charge: number): void {
  const b = x.s.ball, a = askYaw(x.s.players[i]) + gauss(x.s) * .06, v = lerp(12, 21, charge);
  release(x, i, 0, 16); b.vx = cos(a) * v; b.vz = sin(a) * v; b.vy = 1 + charge * 4; b.sx = b.sy = b.sz = 0; x.s.players[i].actA = a;
  emit(x, 'pass', i, -1, clamp(v / 21, 0, 1));
}

/* ------------------------------------------------ FULL SEND */
export const canSend = (x: Ctx, i: number) => x.s.ball.owner === i && x.s.heat[teamOf(i)] >= HEAT_MAX && !isKeeper(i);
export function launchSend(x: Ctx, i: number): void {
  const { s } = x, b = s.ball, team = teamOf(i), d = attackDir(team), k = s.players[OUTFIELD + 1 - team], p = s.players[i];
  release(x, i, 3, 30); s.heat[team] = 0; s.stats[i].shots++;
  b.tx = d * (PITCH.halfL + .7); b.tz = (Math.abs(p.input.mz) > .4 ? Math.sign(p.input.mz) : k.z > 0 ? -1 : 1) * lerp(.7, 1.45, rand(s)); b.ty = lerp(.45, 1.65, rand(s));
  b.flight = Math.max(SEND.minTicks, Math.round(hyp(b.tx - b.x, b.tz - b.z) / SEND.speed / DT)); b.superT = b.flight; b.superBy = i; b.sx = b.sy = b.sz = 0;
  p.actA = atan2(b.tz - b.z, b.tx - b.x);
  emit(x, 'super', i, -1, 1, SUPERS.findIndex(q => q.id === x.c.lineup[i].superId));
}
const off = { y: 0, z: 0 };
function shape(path: string, t: number, side: number, len: number): void {
  const e = sin(Math.PI * t) * clamp(len / 34, .5, 1);   // tighter when there is less room to show off
  off.y = 0; off.z = 0;
  if (path === 'curl') { off.z = side * 3.2 * e; off.y = .7 * e; }
  else if (path === 'corkscrew') { const a = t * Math.PI * Math.min(7, len / 7), r = .95 * e; off.z = cos(a) * r; off.y = sin(a) * r + 1 * e; }
  else if (path === 'dip') off.y = 3.3 * sin(Math.PI * t * (1.28 - .28 * t));
  else if (path === 'zigzag') { const q = (t * 2.5 + .25) % 1; off.z = side * 1.5 * e * (Math.abs(q * 2 - 1) * 2 - 1); off.y = .35 * e; }
  else if (path === 'split') { off.z = side * .8 * sin(t * Math.PI * 2) * e; off.y = .8 * e; }
  else off.y = .25 * e;
}
const LINE = 5;
/** A FULL SEND rides a planned curve that always closes on its target, however it is knocked about on the way. */
export function flySend(x: Ctx): void {
  const b = x.s.ball, path = SUPERS.find(q => q.id === x.c.lineup[b.superBy]?.superId)?.path ?? 'straight', n = b.superT, side = b.tz > 0 ? -1 : 1;
  // up and across are settled a few ticks early, so that from a tight angle it swings in front of goal and then goes in, never through a post
  const f = Math.max(1, b.flight - LINE), at = (k: number) => clamp(1 - (k - LINE) / f, 0, 1), m = Math.max(1, n - LINE);
  shape(path, at(n), side, b.flight); const y0 = b.y - off.y, z0 = b.z - off.z; shape(path, at(n - 1), side, b.flight);
  let nx = b.x + (b.tx - b.x) / n; const ny = clamp(y0 + (b.ty - y0) / m + off.y, BALL_R, 4.8), nz = clamp(z0 + (b.tz - z0) / m + off.z, -PITCH.halfW + .3, PITCH.halfW - .3), wait = PITCH.halfL - .3;
  if (Math.abs(nx) > wait && (Math.abs(nz) > 1.66 || ny > 1.86)) nx = Math.sign(nx) * wait;
  b.vx = (nx - b.x) / DT; b.vy = (ny - b.y) / DT; b.vz = (nz - b.z) / DT; b.x = nx; b.y = ny; b.z = nz; b.superT--;
  b.sz = -b.vx * 3; b.sy = side * 20;
}
export function cancelSend(x: Ctx, i: number): void { const t = teamOf(i); x.s.heat[t] *= 1 - SEND.tackledLoss; addHeat(x, t, 0); }
