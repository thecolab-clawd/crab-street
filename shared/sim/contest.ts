// Winning the ball: first touches, interceptions, first-time strikes, tackles, slides, shoves and bodies bumping.
import { OUTFIELD, PLAYER_R, PLAYER_H, TEAM_SIZE, isKeeper, teamOf } from '../constants.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN } from '../types.ts';
import type { PlayerState } from '../types.ts';
import { reward } from './heat.ts';
import { cancelSend, release, strikePass, strikeShot, touchBall } from './kick.ts';
import { angDiff, atan2, clamp, cos, hyp, hyp3, rand, segDist, sin, st, wrap } from './math.ts';
import { boards } from './wall.ts';
import { clampBody } from './ball.ts';
import { beat, evading, fall, legsOpen, nutmeg, stumble } from './skills.ts';
import { emit, type Ctx } from './state.ts';
import { BALL, HEAT, PASS, POWER, SEND, SHOT, SPACE, TACKLE, TOUCH, WALL } from './tune.ts';

export const MAGNET = powerIndex('magnet'), BOOTS = powerIndex('hightops');
const SHOOTISH = BTN.PASS | BTN.LOB | BTN.SHOOT;
/** Hands and feet free to deal with a ball arriving. */
export const canPlay = (p: PlayerState) => p.act === Act.Run || p.act === Act.Trap || p.act === Act.Emote || (p.act >= Act.Pass && p.act <= Act.Bicycle && p.hit === 1);

export function gainBall(x: Ctx, i: number, incoming: number): void {
  const { s } = x, b = s.ball, p = s.players[i], team = teamOf(i), from = b.last;
  if (from >= 0 && teamOf(from) === team && b.kind === 1) {
    if (from !== i) s.stats[from].passes++;
    reward(x, from, HEAT.pass);
    if (b.wall < 200) { reward(x, from, HEAT.wallpass); emit(x, 'wallpass', from, i, 1); }
  }
  touchBall(x, i); b.owner = i; b.target = -1; b.kind = 0; b.superT = 0; b.legs = -1;
  b.vx = p.vx * .9 + (b.vx - p.vx) * .1; b.vz = p.vz * .9 + (b.vz - p.vz) * .1; b.vy = Math.min(0, b.vy) * .2; b.sy = 0; p.touch = 2;
  // a moment to get it out of your feet, or two players would trade it back and forth for ever
  for (let o = (1 - team) * TEAM_SIZE, e = o + TEAM_SIZE; o < e; o++) { const q = s.players[o]; if (hyp(q.x - p.x, q.z - p.z) < 1.7) q.noBall = Math.max(q.noBall, TOUCH.grace); }
  if (incoming > 4 && p.act !== Act.Skill) { p.act = Act.Trap; p.actT = 0; p.actDur = 10; p.hit = 1; emit(x, 'touch', i, -1, clamp(incoming / 20, .1, 1)); }
}

/** Free ball against everybody. (px,pz) is where it was before this tick, so quick balls cannot skip past a foot. */
export function meetBall(x: Ctx, px: number, pz: number): void {
  const { s } = x, b = s.ball; if (b.owner >= 0 || b.superT > 0) return;
  const to = b.kind === 1 && b.target >= 0 && b.target < OUTFIELD ? s.players[b.target] : null, hung = to !== null && b.vy < -.5 && hyp(to.x - b.x, to.z - b.z) < TOUCH.window;   // dropping onto the man it was meant for: he gets first go
  const sp = hyp(b.vx, b.vz); let who = -1, bd = 9, strike = false;
  for (let i = 0; i < OUTFIELD; i++) {
    const p = s.players[i]; if (p.noBall > 0 || !canPlay(p)) continue;
    const d = segDist(p.x, p.z, px, pz, b.x, b.z), wantKick = (p.bufT > 0 && (p.buf & SHOOTISH) !== 0) || (p.chargeBtn === BTN.SHOOT && b.y > .5);
    const near = hyp(p.x - b.x, p.z - b.z), leaving = near > hyp(p.x - px, p.z - pz) - .01;
    if (wantKick && b.y < (p.fx === BOOTS ? TOUCH.moonH : b.y > TOUCH.strikeH && boards(p.x, p.z).d < WALL.kick ? TOUCH.wallH : TOUCH.strikeH)) {    // the boards give you a leg up
      if (d < (b.target === i && b.y > .5 ? TOUCH.assist : .72) || (d < TOUCH.strike && leaving)) { if (d - .3 < bd) { bd = d - .3; who = i; strike = true; } continue; }
      if (!leaving) continue;                                                                  // let it come: he means to hit it, not trap it
    }
    const mine = b.last >= 0 && teamOf(b.last) === teamOf(i), against = b.last >= 0 && !mine && b.kind !== 0;
    if (against && b.kind === 2 && sp > 12) {                                                  // a shot: throw your body in the way, no more
      if (d < TOUCH.block && b.y < PLAYER_H * .92 && !leaving && d < bd) { bd = d; who = i; strike = false; } continue;
    }
    if (against && ((b.vy > 2.2 && b.y > .16) || (leaving && sp > 6 && d > .3))) continue;      // a chip goes over the foot in front of it, and nobody catches a pass from behind
    const r = b.target === i ? TOUCH.receiver : mine || b.kind === 0 ? TOUCH.reach : TOUCH.opp;
    if (b.y < (against ? (hung ? TOUCH.heightHung : TOUCH.heightOpp) : TOUCH.height) && d < r + (p.fx === MAGNET ? .25 : 0) && d < bd) { bd = d; who = i; strike = false; }
  }
  if (who < 0) return blocks(x, px, pz);
  const p = s.players[who], by = b.last, foe = by >= 0 && teamOf(by) !== teamOf(who);
  if (strike) return firstTime(x, who);
  if (foe && b.y < .42 && sp > 4.5 && b.legs !== who && !isKeeper(by)) {
    // where the ball's line passes the body: only something straight at him can go through
    const lat = Math.abs((p.x - b.x) * b.vz - (p.z - b.z) * b.vx) / sp; b.legs = who;
    if (lat < MEGAP(b.kind) && legsOpen(x, who, by)) return nutmeg(x, by, who);
  }
  const rel = hyp3(b.vx - p.vx, b.vz - p.vz, b.vy * .7071), hard = (foe ? TOUCH.hardOpp : TOUCH.hard) + 2 * st(x.c.lineup[who].stats.skill);
  if (rel > hard && b.target !== who) return deflect(x, who, .3);
  gainBall(x, who, rel);
}
const MEGAP = (kind: number) => (kind === 4 ? .3 : .13);
function deflect(x: Ctx, i: number, e: number): void {
  const { s } = x, b = s.ball, p = s.players[i], sp = hyp(b.vx, b.vz); let nx = b.x - p.x, nz = b.z - p.z; const d = hyp(nx, nz) || 1; nx /= d; nz /= d;
  const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vz -= (1 + e) * vn * nz; }
  const k = .55; b.vx *= k; b.vz *= k; b.vy = Math.max(b.vy * .3, 1 + rand(s) * 2.5); b.vx += (rand(s) - .5) * 3; b.vz += (rand(s) - .5) * 3; b.sx = b.sy = b.sz = 0;
  touchBall(x, i); b.kind = 0; b.target = -1; p.noBall = Math.max(p.noBall, 9); emit(x, 'touch', i, -1, clamp(sp / 25, .2, 1));
}
/** Bodies that cannot control it still get in the way. */
function blocks(x: Ctx, px: number, pz: number): void {
  const { s } = x, b = s.ball, sp = hyp(b.vx, b.vz); if (sp < 3 || b.last < 0) return;
  for (let i = 0; i < OUTFIELD; i++) {
    const p = s.players[i]; if (teamOf(i) === teamOf(b.last) || b.legs === i) continue;
    const low = p.act === Act.Slide || p.act === Act.Fall, r = low ? .62 : .27; if (canPlay(p) && p.noBall === 0) continue;
    if (b.y > (low ? .6 : PLAYER_H + p.y) || segDist(p.x, p.z, px, pz, b.x, b.z) > r) continue;
    b.legs = i; if (p.act === Act.Stumble && rand(s) < .5) continue; deflect(x, i, BALL.body); return;
  }
}
/** Strike it without stopping it: the height and the way you face decide what it looks like. */
export function firstTime(x: Ctx, i: number): void {
  const { s } = x, p = s.players[i], b = s.ball, bit = p.bufT > 0 ? p.buf : p.chargeBtn, charge = p.bufT > 0 ? p.bufC : p.charge, h = b.y;
  p.buf = 0; p.bufT = 0; p.charge = 0; p.chargeBtn = 0; p.hit = 1; p.foot = angDiff(p.face, atan2(b.z - p.z, b.x - p.x)) > 0 ? 1 : 0;
  if (bit === BTN.SHOOT) {
    const toGoal = cos(p.face) * (teamOf(i) === 0 ? 1 : -1), how = h > .85 && toGoal < -.15 ? 4 : h > 1.35 ? 3 : h > .42 ? 2 : 1;
    p.act = how === 4 ? Act.Bicycle : how === 3 ? Act.Header : how === 2 ? Act.Volley : Act.Shoot; p.actT = SHOT.contact; p.actDur = how === 4 ? 44 : SHOT.dur;
    if (how >= 3 && p.y < .15) p.vy = Math.max(2.2, Math.min(6.5, Math.sqrt(Math.max(0, h - 1.2) * 30)));
    strikeShot(x, i, Math.max(.3, charge), how);
  } else {
    const lob = bit === BTN.LOB; p.act = h > 1.35 ? Act.Header : lob ? Act.Lob : Act.Pass; p.actT = lob ? PASS.lobContact : PASS.contact; p.actDur = lob ? PASS.lobDur : PASS.dur; if (h > 1.35 && p.y < .15) p.vy = 2.6;
    strikePass(x, i, lob, charge, true);
  }
}
/** Running into a loose touch: the defender who is plainly nearer to it takes it. */
export function pokeSteal(x: Ctx, reach: number, edge: number): void {
  const { s } = x, b = s.ball, o = b.owner; if (o < 0 || isKeeper(o) || b.y > .7) return;
  const p = s.players[o], dO = hyp(b.x - p.x, b.z - p.z), t = (1 - teamOf(o)) * TEAM_SIZE; if (p.act === Act.Skill || p.act === Act.FullSend || p.act === Act.WallRun) return;
  for (let k = 0; k < TEAM_SIZE; k++) {
    const j = t + (s.tick & 1 ? k : TEAM_SIZE - 1 - k), q = s.players[j]; if (q.noBall > 0 || q.cool > 0 || !canPlay(q)) continue;
    const d = hyp(b.x - q.x, b.z - q.z); if (d < reach && d + edge + (p.input.buttons & BTN.CLOSE ? .12 : 0) < dO) { p.noBall = 16; p.combo = 0; gainBall(x, j, 5); s.stats[j].tackles++; reward(x, j, HEAT.tackle * .5); emit(x, 'tackle', j, o, .4); return; }
  }
}

/* ------------------------------------------------ going in */
export function startTackle(x: Ctx, i: number, slide: boolean): void {
  const p = x.s.players[i], b = x.s.ball, n = p.input, toBall = atan2(b.z + b.vz * .1 - p.z, b.x + b.vx * .1 - p.x), ask = hyp(n.mx, n.mz) > .3 ? atan2(n.mz, n.mx) : p.face;
  const d = hyp(b.x - p.x, b.z - p.z), a = d < (slide ? 3.6 : 2.4) && Math.abs(angDiff(ask, toBall)) < 1.2 ? toBall : ask;
  p.act = slide ? Act.Slide : Act.Tackle; p.actT = 0; p.actDur = slide ? TACKLE.slideDur : TACKLE.dur; p.actA = wrap(p.face + clamp(angDiff(p.face, a), -2, 2)); p.hit = 0;   // nobody lunges backwards; movePlayer builds it up
  if (slide) p.stamina = Math.max(0, p.stamina - .08);
  emit(x, slide ? 'slide' : 'tackle', i, -1, 0, -1, p); // v 0: the attempt. A second 'tackle' with v > 0 is the ball being won
}
export function tackleTick(x: Ctx, i: number): void {
  const { s, c } = x, p = s.players[i], b = s.ball, slide = p.act === Act.Slide, t = p.actT;
  if (p.actT >= p.actDur) {
    if (slide) { p.act = Act.GetUp; p.actT = 0; p.actDur = p.hit ? 8 : TACKLE.slideMiss; } else { p.act = Act.Run; p.actT = p.actDur = 0; }
    p.cool = p.hit ? TACKLE.cool : TACKLE.missCool; return;
  }
  if (p.hit || t < (slide ? TACKLE.slideFrom : TACKLE.from) || t > (slide ? TACKLE.slideTo : TACKLE.to)) return;
  const fx = p.x + cos(p.actA) * .4, fz = p.z + sin(p.actA) * .4, d = hyp(b.x - fx, b.z - fz), o = b.owner;
  if (b.y > .8 && !(o >= 0 && s.players[o].act === Act.FullSend)) return;
  if (d > (slide ? TACKLE.slideReach : TACKLE.reach) || b.superT > 0) return;
  if (o >= 0 && (teamOf(o) === teamOf(i) || isKeeper(o))) return;
  p.hit = 1;
  if (o < 0) {                                       // loose: a toe on it
    if (slide) { touchBall(x, i); b.kind = 0; b.target = -1; b.vx = cos(p.actA) * 8; b.vz = sin(p.actA) * 8; b.vy = 1; p.noBall = 12; emit(x, 'touch', i, -1, .5); } else { p.act = Act.Run; p.actDur = 0; gainBall(x, i, 5); }
    return;
  }
  const v = s.players[o], me = st(c.lineup[i].stats.tackle), him = st(c.lineup[o].stats.skill);
  const springy = v.fx === BOOTS;                    // moon boots: slides go underneath, and he is harder to pin down
  if (evading(x, o) || (slide && springy)) { if (springy && v.y === 0) v.vy = 3; beat(x, o, i, TACKLE.beaten); p.cool = 20; return; }
  const bx = v.x - p.x, bz = v.z - p.z, body = cos(angDiff(atan2(bz, bx), atan2(b.z - p.z, b.x - p.x))) > .8 && hyp(bx, bz) < hyp(b.x - p.x, b.z - p.z);
  let win = TACKLE.win + .16 * (me - him) + (hyp(b.x - v.x, b.z - v.z) > .7 ? .18 : 0) - (v.input.buttons & BTN.CLOSE ? .14 : 0) + (slide ? .1 : 0) + (v.act === Act.FullSend ? .25 : 0) + (v.act === Act.Skill ? .15 : 0) - (springy ? POWER.boots : 0);
  if (body && !slide) win *= TACKLE.behind;
  if (rand(s) > win) { p.cool = TACKLE.missCool; if (!slide) stumble(p, 14); emit(x, 'touch', i, o, .3); return; }
  if (v.act === Act.FullSend) cancelSend(x, o);
  s.stats[i].tackles++; reward(x, i, slide ? HEAT.slide : HEAT.tackle); v.combo = 0; v.comboT = 0; v.noBall = 28;
  if (slide || rand(s) < .4 - .2 * me) {
    const a = p.actA + (rand(s) - .5) * 1.1, sp = slide ? 7.5 : 4.8; b.owner = -1; touchBall(x, i); b.kind = 0; b.target = -1; b.legs = -1; b.wall = 600; b.vx = cos(a) * sp; b.vz = sin(a) * sp; b.vy = .8;
    if (slide) p.noBall = 14;
  } else { p.act = Act.Run; p.actT = p.actDur = 0; gainBall(x, i, 5); }
  if (slide) { fall(v, TACKLE.fall); v.vx = v.vx * .5 + p.vx * .25; v.vz = v.vz * .5 + p.vz * .25; emit(x, 'fall', o, i, .7, -1, v); } else stumble(v, TACKLE.stun);
  emit(x, 'tackle', i, o, slide ? 1 : .8);
}
export function shoveTick(x: Ctx, i: number): void {
  const { s, c } = x, p = s.players[i]; if (p.actT >= p.actDur) { p.act = Act.Run; p.actT = p.actDur = 0; p.cool = TACKLE.shoveCool; return; }
  if (p.hit || p.actT < 4 || p.actT > 8) return;
  const t = (1 - teamOf(i)) * TEAM_SIZE;
  for (let j = t; j < t + TEAM_SIZE; j++) {
    const q = s.players[j], dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz) || 1; if (d > TACKLE.shoveReach || q.act === Act.Fall || Math.abs(angDiff(p.face, atan2(dz, dx))) > 1.1) continue;
    p.hit = 1; const edge = st(c.lineup[i].stats.body) - st(c.lineup[j].stats.body), won = rand(s) < .58 + .3 * edge - (q.input.buttons & BTN.CLOSE ? .15 : 0);
    if (!won) { stumble(p, 12); p.vx -= dx / d * 2; p.vz -= dz / d * 2; q.vx += dx / d * 1; q.vz += dz / d * 1; }
    else {
      const f = 3.6 + 1.2 * edge; if (q.act === Act.FullSend) cancelSend(x, j);
      stumble(q, 16); q.vx += dx / d * f; q.vz += dz / d * f; if (s.ball.owner === j) { s.ball.owner = -1; touchBall(x, i); s.ball.kind = 0; s.ball.target = -1; q.noBall = 22; }
    }
    emit(x, 'shove', i, j, won ? 1 : .4, -1, q); return;
  }
}

/** Bodies are solid. The heavier one gives less ground. Settled over a few rounds, so a heap comes apart instead of being squeezed. */
export function bumpBodies(x: Ctx): void {
  const P = x.s.players, n = P.length, B = x.c.lineup, owner = x.s.ball.owner;
  for (let round = 0; round < 3; round++) {
    let any = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const p = P[i], q = P[j]; let dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz; const same = teamOf(i) === teamOf(j); if (d2 >= SPACE.own * SPACE.own) continue;
      if (d2 < 1e-6) { dx = .001; dz = i & 1 ? .001 : -.001; d2 = 2e-6; }
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
      if (same && !round) {                                                  // friends drift apart, whoever has the ball least
        const f = SPACE.push * (1 - d / SPACE.own) / 60, a = owner === i ? 0 : p.slot >= 0 ? .4 : 1, b = owner === j ? 0 : q.slot >= 0 ? .4 : 1; p.vx -= nx * f * a; p.vz -= nz * f * a; q.vx += nx * f * b; q.vz += nz * f * b;
      }
      const loose = p.act === Act.Fall || q.act === Act.Fall || (!same && (slips(p) || slips(q))), r = loose ? SPACE.slip : SPACE.core; if (d >= r - 1e-4) continue;
      any = true; const w = clamp(.5 + .25 * (st(B[j].stats.body) - st(B[i].stats.body)), .2, .8), gap = d < SPACE.slip ? Math.max(SPACE.slip - d, SPACE.step) : Math.min(r - d, SPACE.step);   // coming out of a slip they ease apart
      p.x -= nx * gap * w; p.z -= nz * gap * w; q.x += nx * gap * (1 - w); q.z += nz * gap * (1 - w);
      const vn = (q.vx - p.vx) * nx + (q.vz - p.vz) * nz; if (vn < 0) { p.vx += vn * nx * w * .9; p.vz += vn * nz * w * .9; q.vx -= vn * nx * (1 - w) * .9; q.vz -= vn * nz * (1 - w) * .9; }
    }
    for (let i = 0; i < n; i++) clampBody(P[i], PLAYER_R); if (!any) return;
  }
}
/** Room to slip past: a man in mid trick, and one who has just been beaten. */
const slips = (p: PlayerState) => p.act === Act.Skill || p.act === Act.WallRun || p.act === Act.Stumble;
/** Someone brave stands in front of a FULL SEND. */
export function blockSend(x: Ctx, px: number, pz: number): void {
  const { s } = x, b = s.ball; if (b.superT <= 0) return; const t = (1 - teamOf(b.superBy)) * TEAM_SIZE;
  for (let j = t; j < t + TEAM_SIZE; j++) {
    const q = s.players[j]; if (b.legs === j || b.y > PLAYER_H || q.act === Act.Fall || segDist(q.x, q.z, px, pz, b.x, b.z) > .45) continue;
    b.legs = j; const sp = hyp(b.vx, b.vz) || 1, brave = rand(s) < SEND.block; fall(q, 60); q.vx = b.vx / sp * 6; q.vz = b.vz / sp * 6; q.vy = 3; emit(x, 'fall', j, b.superBy, 1, -1, q);
    if (brave) { b.superT = 0; b.kind = 0; touchBall(x, j); const a = atan2(b.vz, b.vx) + Math.PI + (rand(s) - .5) * 2.2; b.vx = cos(a) * 9; b.vz = sin(a) * 9; b.vy = 5; emit(x, 'save', j, b.superBy, 1); return; }
  }
}
