// Skill moves: each is a ball path in the body's own frame plus a body motion, a window in which it beats a tackle, and an exit.
import { BALL_R, DT, TEAM_SIZE, teamOf } from '../constants.ts';
import { SKILLS } from '../content/skills.ts';
import { Act, BTN } from '../types.ts';
import type { PlayerState } from '../types.ts';
import { collide } from './ball.ts';
import { payTrick, reward } from './heat.ts';
import { release, touchBall } from './kick.ts';
import { angDiff, atan2, clamp, cos, hyp, lerp, rand, sin, smooth, st, turnTo, wrap } from './math.ts';
import { emit, type Ctx } from './state.ts';
import { CHAIN, HEAT, MEG } from './tune.ts';

interface Move {
  /** Ball keys: [t 0..1, ahead, to the right, height above the ground]. */
  path: [number, number, number, number][];
  /** Body speed ahead and to the right over the move, m/s: [t, ahead, right]. */
  body: [number, number, number][];
  /** Part of the move during which a tackle misses. */
  safe: [number, number];
  turn: number;    // how far the body ends up turned, to the right
  spin?: number;   // extra full turns on the way
  exit: number;    // speed out of the move, m/s
  bite: number;    // chance a close defender who is not jockeying is wrong-footed
}
// Written for the right-hand side; left versions are mirrored.
const M: Record<string, Move> = {
  stepover: { path: [[0, .5, 0, 0], [.5, .52, 0, 0], [1, .55, 0, 0]], body: [[0, 3.6, 0], [.5, 3, -.8], [1, 5, .8]], safe: [.35, .6], turn: .25, exit: 6.2, bite: .3 },
  roll: { path: [[0, .48, 0, 0], [.25, .42, .3, 0], [.7, .4, .5, 0], [1, .5, .1, 0]], body: [[0, 2, 1.5], [.3, 1.6, 5.4], [.8, 2.4, 4.6], [1, 4, 2]], safe: [.22, .72], turn: .35, exit: 6, bite: .25 },
  dragback: { path: [[0, .55, 0, 0], [.25, .4, .05, 0], [.6, -.25, .3, 0], [1, -.6, 0, 0]], body: [[0, .5, 0], [.3, -1, 0], [1, -4.6, 0]], safe: [.3, .65], turn: Math.PI, exit: 5.8, bite: .3 },
  panna: { path: [[0, .5, 0, 0], [1, .6, 0, 0]], body: [[0, 3.5, 0], [.5, 4.8, 2.6], [1, 6.8, .3]], safe: [0, .3], turn: 0, exit: 7, bite: 0 },
  elastico: { path: [[0, .5, 0, 0], [.35, .5, -.45, 0], [.5, .52, -.42, 0], [.8, .5, .55, 0], [1, .55, .35, 0]], body: [[0, 4, 0], [.35, 3.6, -2.4], [.6, 3.6, 5], [1, 5, 4.6]], safe: [.42, .88], turn: .6, exit: 7.2, bite: .45 },
  rainbow: { path: [[0, .4, 0, 0], [.2, -.22, .05, .1], [.35, -.3, 0, 1], [.6, .5, 0, 2.75], [.85, 1.1, 0, 2.2], [1, 1, 0, 1.25]], body: [[0, 4.4, 0], [.3, 4.6, 0], [.6, 6.6, .9], [1, 6.6, -.4]], safe: [.36, .95], turn: 0, exit: 6.8, bite: .2 },
  roulette: { path: [[0, .5, 0, 0], [.25, .2, .42, 0], [.5, .1, .46, 0], [.75, .3, .4, 0], [1, .55, 0, 0]], body: [[0, 3.6, 0], [.3, 3.4, 2.6], [.7, 4.4, 2.4], [1, 6, 0]], safe: [.2, .72], turn: 0, spin: 1, exit: 6.6, bite: .35 },
  croqueta: { path: [[0, .42, -.2, 0], [.25, .42, -.35, 0], [.75, .42, .5, 0], [1, .5, .25, 0]], body: [[0, 2.5, 1], [.3, 2.8, 6.2], [.75, 3.4, 5.6], [1, 5.4, 1]], safe: [.2, .8], turn: .1, exit: 6.6, bite: .3 },
  sombrero: { path: [[0, .5, 0, 0], [.15, .6, 0, .3], [.5, .95, .05, 2.4], [.8, .95, 0, 1.7], [1, .8, 0, .7]], body: [[0, 2.5, 0], [.3, 4.4, 2.2], [.65, 5.8, .4], [1, 5.6, -1.6]], safe: [.2, .9], turn: 0, exit: 6.2, bite: .2 },
  hocus: { path: [[0, .5, .1, 0], [.3, .05, .4, 0], [.5, -.35, .1, 0], [.75, 0, -.45, 0], [1, .5, -.45, 0]], body: [[0, 2.4, 0], [.4, 1.6, 1.6], [.7, 3, -4.6], [1, 5.4, -3]], safe: [.3, .85], turn: -.6, exit: 6.8, bite: .5 },
  atw: { path: [[0, .42, 0, 0], [.12, .5, .05, .45], [.3, .6, .4, .75], [.45, .35, .5, 1.05], [.6, .2, 0, .8], [.75, .5, -.1, .4], [.9, .5, .1, .7], [1, .45, 0, .1]], body: [[0, .6, 0], [1, .2, 0]], safe: [2, 3], turn: 0, exit: 2, bite: 0 },
  heelflick: { path: [[0, .6, 0, 0], [.3, .15, 0, 0], [.55, -.3, .3, 0], [1, 0, .75, 0]], body: [[0, 5, 0], [.4, 2.4, .6], [1, .4, 5]], safe: [.25, .75], turn: 1.75, exit: 6.4, bite: .45 },
  fakeshot: { path: [[0, .5, 0, 0], [.6, .45, 0, 0], [1, .5, .2, 0]], body: [[0, 2.4, 0], [.6, 1.6, 0], [1, 4.4, 1.6]], safe: [.35, .85], turn: .5, exit: 6, bite: .55 },
};
const specs = SKILLS.map(d => ({ m: M[d.id] ?? M[d.id.replace(/[LR]$/, '')], side: d.id.endsWith('L') ? -1 : 1 }));
const PANNA = SKILLS.findIndex(d => d.id === 'panna'), OVER = SKILLS.map(d => d.id === 'rainbow' || d.id === 'sombrero');
export const FAKE = SKILLS.findIndex(d => d.id === 'fakeshot');

function sample(keys: number[][], t: number, out: number[]): void {
  let k = 1; while (k < keys.length - 1 && keys[k][0] < t) k++;
  const a = keys[k - 1], b = keys[k], u = smooth((t - a[0]) / (b[0] - a[0])); for (let i = 1; i < a.length; i++) out[i - 1] = lerp(a[i], b[i], u);
}
/** The flick of the aim stick relative to where the body faces, plus the held modifier, names the move. */
export function pickSkill(p: PlayerState): number {
  const n = p.input, c = cos(p.face), s = sin(p.face), f = n.ax * c + n.az * s, r = -n.ax * s + n.az * c;
  const flick = hyp(f, r) < .35 ? 'none' : Math.abs(f) >= Math.abs(r) ? (f > 0 ? 'f' : 'b') : r > 0 ? 'r' : 'l';
  const mod = n.buttons & BTN.CLOSE ? 'close' : n.buttons & BTN.SPRINT ? 'sprint' : '';
  return SKILLS.findIndex(d => d.flick === flick && d.mod === mod);
}
export function startSkill(x: Ctx, i: number, id: number, from = x.s.players[i].face): void {
  const p = x.s.players[i], b = x.s.ball;
  p.act = Act.Skill; p.skill = id; p.actT = 0; p.actDur = SKILLS[id].dur; p.actA = from; p.hit = 0; p.charge = 0; p.chargeBtn = 0; p.buf = 0; p.bufT = 0;
  // moves without a side of their own go to the side the runner is leaning, else away from the nearest defender
  const lean = angDiff(p.face, atan2(p.input.mz, p.input.mx)); let side = hyp(p.input.mx, p.input.mz) > .3 && Math.abs(lean) > .25 ? Math.sign(lean) : 0;
  if (!side) { const o = nearest(x, i, 3.5); side = o >= 0 ? -Math.sign(angDiff(p.face, atan2(x.s.players[o].z - p.z, x.s.players[o].x - p.x))) || 1 : p.z > 0 ? -1 : 1; if (cos(p.face) < 0 && o < 0) side = -side; }
  p.foot = side > 0 ? 1 : 0;
  if (id === PANNA) { const o = nearest(x, i, 3); if (o >= 0) { const q = x.s.players[o], a = atan2(q.z + q.vz * .12 - b.z, q.x + q.vx * .12 - b.x); if (Math.abs(angDiff(p.face, a)) < .9) p.actA = a; } }
  emit(x, 'skill', i, -1, .5, id, p);
}
const sideOf = (p: PlayerState) => { const e = specs[p.skill]; return SKILLS[p.skill].mirror ? e.side : p.foot ? 1 : -1; };
function nearest(x: Ctx, i: number, r: number): number {
  const p = x.s.players[i]; let best = -1; const o = (1 - teamOf(i)) * TEAM_SIZE;
  for (let j = o; j < o + TEAM_SIZE; j++) { const d = hyp(x.s.players[j].x - p.x, x.s.players[j].z - p.z); if (d < r) { r = d; best = j; } }
  return best;
}
/** Would a tackle arriving now miss? */
export function evading(x: Ctx, i: number): boolean {
  const p = x.s.players[i]; if (p.act === Act.WallRun) return p.actT > 5 && p.actT < 24; if (p.act !== Act.Skill || p.skill < 0) return false;
  const w = specs[p.skill].m.safe, t = p.actT / p.actDur; return (t >= w[0] && t <= w[1]) || x.s.ball.y > .95;
}

const bv = [0, 0, 0], mv = [0, 0];
/** Body half of the move: called instead of normal running. */
export function skillBody(x: Ctx, i: number): void {
  const p = x.s.players[i], e = specs[p.skill], t = p.actT / p.actDur, sd = sideOf(p); sample(e.m.body, t, mv);
  const c = cos(p.actA), s = sin(p.actA), r = mv[1] * sd, k = 1 + .08 * st(x.c.lineup[i].stats.pace), g = p.actT < 5 ? .3 : .55;
  p.vx += ((mv[0] * c - r * s) * k - p.vx) * g; p.vz += ((mv[0] * s + r * c) * k - p.vz) * g;
  p.face = turnTo(p.face, wrap(p.actA + e.m.turn * sd * smooth((t - .3) / .7) + (e.m.spin ?? 0) * Math.PI * 2 * sd * smooth(t)), .34);
}
/** Ball half: runs while the performer owns the ball. */
export function skillBall(x: Ctx, i: number): void {
  const p = x.s.players[i], b = x.s.ball, e = specs[p.skill], d = SKILLS[p.skill], t = p.actT / p.actDur, sd = sideOf(p);
  if (p.actT === 1) for (let k = 0; k < 4; k++) if (b.y > .6) b.y -= .1;
  if (p.skill === PANNA && p.actT >= 6) return poke(x, i);
  // a hard move can get away from you, early enough for a defender to notice; mostly when somebody is on top of you
  if (!OVER[p.skill] && p.actT === Math.round(p.actDur * .45) && rand(x.s) < d.hard * (nearest(x, i, 1.3) >= 0 ? .3 : .08) * (1 - .8 * st(x.c.lineup[i].stats.skill))) {
    const a = p.actA + (rand(x.s) - .5) * 2.4; release(x, i, 0, 10); b.vx = cos(a) * 5; b.vz = sin(a) * 5; b.vy = Math.min(b.vy, 1); p.act = Act.Stumble; p.actT = 0; p.actDur = 12; p.skill = -1; p.cool = 20;
    emit(x, 'touch', i, -1, .8); return;
  }
  sample(e.m.path, Math.min(1, t + 1 / p.actDur), bv);
  const c = cos(p.actA), s = sin(p.actA), r = bv[1] * sd, tx = p.x + p.vx * DT + bv[0] * c - r * s, tz = p.z + p.vz * DT + bv[0] * s + r * c, ty = BALL_R + bv[2];
  const g = clamp(p.actT / 6, .25, 1), ox = b.x, oy = b.y, oz = b.z;       // ease out of wherever the ball was
  b.x += (tx - b.x) * g; b.y += (ty - b.y) * g; b.z += (tz - b.z) * g; collide(b);
  b.vx = (b.x - ox) / DT; b.vy = (b.y - oy) / DT; b.vz = (b.z - oz) / DT; b.sz = -b.vx / BALL_R; b.sx = b.vz / BALL_R; b.sy = 0;
}
function poke(x: Ctx, i: number): void {
  const p = x.s.players[i], b = x.s.ball, o = nearest(x, i, 2.8);
  let a = p.actA; if (o >= 0) { const q = x.s.players[o], to = atan2(q.z + q.vz * .1 - b.z, q.x + q.vx * .1 - b.x); if (Math.abs(angDiff(a, to)) < .7) a = to; }
  const v = o >= 0 ? MEG.push : 5.6; release(x, i, 4, o >= 0 ? 12 : 6); b.target = i; b.vx = cos(a) * v; b.vz = sin(a) * v; b.vy = 0; b.y = Math.min(b.y, BALL_R + .05);
  b.tx = b.x + cos(a) * 3; b.tz = b.z + sin(a) * 3; p.hit = 1; emit(x, 'touch', i, -1, .7);
}
/** Sent the wrong way: weight goes where the feint said, the runner gets a yard. */
export function beat(x: Ctx, i: number, o: number, ticks: number = CHAIN.wrong): void {
  const p = x.s.players[i], q = x.s.players[o], id = p.skill, yaw = atan2(q.z - p.z, q.x - p.x), out = p.act === Act.Skill && id >= 0 ? p.actA + specs[id].m.turn * sideOf(p) : atan2(p.vz, p.vx), a = wrap(yaw + (angDiff(yaw, out) > 0 ? -1 : 1) * Math.PI / 2);
  stumble(q, ticks); q.actA = a; q.vx = q.vx * .55 + cos(a) * 1.8; q.vz = q.vz * .55 + sin(a) * 1.8; q.noBall = Math.max(q.noBall, ticks + 4); p.burst = Math.max(p.burst, CHAIN.beaten);
  reward(x, i, HEAT.beat); emit(x, 'skill', i, o, 1, id, q);
}
const facing = (p: PlayerState, a: number, q: PlayerState) => Math.abs(angDiff(a, atan2(q.z - p.z, q.x - p.x))) < 1.5;
/** Over the head: whoever comes charging in is left behind, whoever holds his ground and jockeys gets to head it away. No dice. */
function overhead(x: Ctx, i: number): void {
  const p = x.s.players[i], b = x.s.ball, o = (1 - teamOf(i)) * TEAM_SIZE, up = Math.round(p.actDur * .42), dn = Math.round(p.actDur * .8); if (p.actT !== up && p.actT !== dn) return;
  for (let j = o; j < o + TEAM_SIZE; j++) {
    const q = x.s.players[j], D = hyp(q.x - p.x, q.z - p.z), jock = (q.input.buttons & BTN.CLOSE) !== 0; if (!facing(p, p.actA, q) || q.act === Act.Fall) continue;
    if (p.actT === up) { if (D < 2.2 && !jock && (q.act === Act.Run || q.act === Act.Tackle)) { p.hit = 1; beat(x, i, j, CHAIN.wrong + 5); } }
    else if (jock && q.act === Act.Run && q.noBall === 0 && hyp(q.x - b.x, q.z - b.z) < 1) {
      release(x, i, 0, 22); touchBall(x, j); const a = atan2(p.z - q.z, p.x - q.x) + .7; b.vx = cos(a) * 4; b.vz = sin(a) * 4; b.vy = 1; stumble(p, 14); p.cool = 16; emit(x, 'touch', j, i, .7); return;
    }
  }
}
/** Called on every tick of the move; wrong-foots whoever fell for it, pays out and hands control back at the end. */
export function skillTick(x: Ctx, i: number): void {
  const p = x.s.players[i], e = specs[p.skill], id = p.skill;
  if (OVER[id]) { overhead(x, i); if (p.act !== Act.Skill) return; }
  else if (!p.hit && id !== PANNA && p.actT === Math.round(p.actDur * .6)) {
    p.hit = 1; const o = nearest(x, i, id === FAKE ? 2.8 : 1.95);
    if (o >= 0) {
      const q = x.s.players[o], D = hyp(p.x - q.x, p.z - q.z) || 1, closing = (q.vx * (p.x - q.x) + q.vz * (p.z - q.z)) / D;
      // coming in fast he cannot stop himself. Jockeying he sees one feint through, but two or three in a row turn anybody
      const sold = e.m.bite > 0 && (q.act === Act.Tackle || closing > 2.8), calm = q.input.buttons & BTN.CLOSE ? .22 + .2 * Math.min(3, p.comboT > 0 ? p.combo : 0) : 1, edge = 1 + .5 * (st(x.c.lineup[i].stats.skill) - st(x.c.lineup[o].stats.tackle));
      if (facing(p, p.actA, q) && (q.act === Act.Run || q.act === Act.Tackle) && (sold || rand(x.s) < e.m.bite * calm * edge)) beat(x, i, o);
    }
  }
  if (p.actT >= p.actDur) finishSkill(x, i);
}
/** Hand control back, paid and with a change of pace. Returns the way he comes out of it. */
export function finishSkill(x: Ctx, i: number): number {
  const p = x.s.players[i], e = specs[p.skill], id = p.skill, sd = sideOf(p), a = wrap(p.actA + e.m.turn * sd), own = x.s.ball.owner === i || (id === PANNA && x.s.ball.target === i), watched = nearest(x, i, 3.6) >= 0;
  p.act = Act.Run; p.actT = 0; p.actDur = 0; p.skill = -1; p.cool = 4; p.touch = 0; p.hit = 0;
  if (id !== FAKE || p.input.buttons & BTN.SPRINT || hyp(p.input.mx, p.input.mz) > .3) { const dx = cos(a) * e.m.exit - p.vx, dz = sin(a) * e.m.exit - p.vz, d = hyp(dx, dz), k = d > 2.2 ? 2.2 / d : 1; p.vx += dx * k; p.vz += dz * k; }
  if (own) { payTrick(x, i, id, watched); if (watched && e.m.bite > 0) p.burst = Math.max(p.burst, CHAIN.burst); }
  return a;
}
export function stumble(q: PlayerState, t: number): void { q.act = Act.Stumble; q.actT = 0; q.actDur = t; q.skill = -1; q.charge = 0; q.chargeBtn = 0; q.combo = 0; }
export function fall(q: PlayerState, t: number): void { q.act = Act.Fall; q.actT = 0; q.actDur = t; q.skill = -1; q.charge = 0; q.chargeBtn = 0; q.combo = 0; q.noBall = Math.max(q.noBall, t + 10); }

/** Are his legs open? A panna is won by looking: yes if he lunges, stands square or is caught shuffling sideways; no if he is set in a jockey. */
export function gate(q: PlayerState): boolean {
  if (q.act === Act.Slide || q.act === Act.Fall) return false; if (q.act === Act.Tackle || q.act === Act.Stumble) return true;
  return !(q.input.buttons & BTN.CLOSE) || Math.abs(q.vz * cos(q.face) - q.vx * sin(q.face)) > MEG.shuffle;
}
/** A low ball has reached a defender's feet: did it go between them? Each kick asks each body once. */
export function legsOpen(x: Ctx, j: number, by: number): boolean {
  const q = x.s.players[j], b = x.s.ball, along = Math.abs(cos(angDiff(q.face, atan2(b.vz, b.vx)))), panna = b.kind === 4;
  if (along < .55 || q.act === Act.Slide || q.act === Act.Fall) return false;
  if (panna) return gate(q);
  const jock = (q.input.buttons & BTN.CLOSE) !== 0, k = q.act === Act.Tackle ? MEG.tackling : jock ? MEG.jockey : MEG.open;
  return rand(x.s) < k * (1 + .15 * st(x.c.lineup[by].stats.skill));
}
export function nutmeg(x: Ctx, by: number, victim: number): void {
  const { s, c } = x, q = s.players[victim], b = s.ball; stumble(q, MEG.stun); if (b.kind === 4) { b.vx *= MEG.slow; b.vz *= MEG.slow; } 
  q.noBall = MEG.stun + 8; // legs take the pace off the ball, so it can be collected round the back
  s.players[by].burst = CHAIN.beaten; s.stats[by].megs++; s.stats[by].points += 100; reward(x, by, HEAT.meg); emit(x, 'nutmeg', by, victim, 1, -1, q);
  if (c.mode === 'panna' && teamOf(by) !== teamOf(victim)) s.score[teamOf(by)]++;
}
