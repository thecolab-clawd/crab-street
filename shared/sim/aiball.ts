// What a bot does with the ball: weigh a shot, each pass and carrying it, then commit for a moment.
import { HEAT_MAX, OUTFIELD, PITCH, TEAM_SIZE, isKeeper } from '../constants.ts';
import { SKILLS } from '../content/skills.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN } from '../types.ts';
import { lane, nature, safeLane, openness, press, shotYaw, type Mind } from './ai.ts';
import { ease } from './assist.ts';
import { boards } from './wall.ts';
import { gate } from './skills.ts';
import { ASSIST, DEFEND, WALL } from './tune.ts';
import { angDiff, atan2, clamp, cos, hyp, rand, sin, turnTo } from './math.ts';

const TEA = powerIndex('teabreak'), BOOT = powerIndex('gumboot');
/** Rough chance of scoring from here. */
function chance(m: Mind): number {
  const { s, d, team } = m, b = s.ball, gx = d * PITCH.halfL, dist = hyp(gx - b.x, b.z), k = s.players[OUTFIELD + 1 - team], ang = Math.abs(b.z) / (dist + .1);
  let g = clamp(1.05 - dist * .068, .01, .85) * (1 - ang * .55); const l = lane(m, b.x, b.z, gx, clamp(b.z * .2, -1, 1)); if (l < .6) g *= .45; else if (l < 1) g *= .8;
  if (k.act === Act.KeeperTea) g = Math.min(.95, g * 2.6); else if (Math.abs(k.z - b.z * .15) > .9 || k.act === Act.GetUp || k.act === Act.Fall) g *= 1.5; return g;
}
/** What having the ball at a spot is worth. */
const worth = (m: Mind, x: number, z: number) => { const D = hyp(m.d * PITCH.halfL - x, z * 1.1); return clamp(.62 - D * .026, .02, .6) + (D < 8 ? .12 : 0); };

export function onBall(m: Mind): void {
  const { s, br, i, team, d, L, out } = m, p = s.players[i], b = s.ball;
  if (p.act === Act.Skill && p.actDur - p.actT === 8 && openness(m, p.x, p.z, 3) < 2.2 && rand(br) < L.trick * (.5 + .5 * nature(m.c, i, 'skill'))) { const f = (['l', 'r', 'b'] as const)[Math.floor(rand(br) * 3)]; flick(m, f, rand(br) < .5 ? 'close' : 'sprint'); return; }   // and another
  if (p.act === Act.Skill || p.act === Act.WallRun || p.act === Act.FullSend || (p.act >= Act.Pass && p.act <= Act.Bicycle && !p.hit)) return;
  if (br.btnT > 0 || br.aimT > 0) return; // already committed to a kick
  const near = openness(m, p.x, p.z, 6), gd = hyp(d * PITCH.halfL - p.x, p.z);
  if (near < 1.7) br.next--;                 // somebody breathing on you hurries the choice
  for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (j !== i && s.players[j].input.buttons & BTN.CALL) { br.next--; break; } // someone is shouting
  if (--br.next <= 0) {
    br.next = L.decide + Math.floor(rand(br) * 5); const err = (rand(br) + rand(br) - 1) * L.err * 1.6 * (1 + ASSIST.wild * ease(s, m.c, team));
    const full = s.heat[team] >= HEAT_MAX; if (full && near > (L.read > .5 ? 1.9 : 1.6) && gd < 22 && rand(br) < .85) { press(m, BTN.SUPER, 2, 0); return; }
    /* shoot */
    const xg = chance(m), relaxedShot = xg * (near < 1 ? .75 : 1);
    /* pass: the best friend, honestly rated */
    let packed = 0; for (let j = (1 - team) * TEAM_SIZE; j < (2 - team) * TEAM_SIZE; j++) if (hyp(s.players[j].x - b.x, s.players[j].z - b.z) < 4) packed++;
    let pv = -1, pj = -1, lob = false, pyaw = 0, hard = 6;
    for (let j = team * TEAM_SIZE; j <= (team + 1) * TEAM_SIZE; j++) {
      const q = s.players[j < (team + 1) * TEAM_SIZE ? j : OUTFIELD + team], gk = j === (team + 1) * TEAM_SIZE; if (q === p || q.act === Act.Fall || (gk && (b.x * d > -4 || near > 1.4))) continue;
      const D = hyp(q.x - p.x, q.z - p.z), lead = D / 11, tx = clamp(q.x + q.vx * lead, -14, 14), tz = clamp(q.z + q.vz * lead, -7.6, 7.6), l = Math.min(lane(m, b.x, b.z, tx, tz), .35 + safeLane(m, b.x, b.z, tx, tz, 11)), o = openness(m, tx, tz, 4);
      let safe = clamp((l - .25) / 1.1, 0, 1) * clamp(o / 2.4, .25, 1) * clamp(1.15 - D * .022, .5, 1), up = false;
      const box = hyp(d * PITCH.halfL - tx, tz) < 7.5, cross = box && Math.abs(b.z - tz) > 3 && gd < 12;
      if (safe < .45 && D > (cross ? 4.5 : 6) && o > (cross ? 1.2 : 2.3)) { safe = (cross ? .68 : .62 - Math.max(0, D - 9) * .03) * clamp(o / 3.2, .25, 1) * (near < 1.2 ? .75 : 1); up = true; }                     // over the top
      if (D < 2.5) safe *= .3; let v = safe * (worth(m, tx, tz) + .2 + o * .035) - (1 - safe) * .55; if (gk) v -= .3; else { v *= 1 + .12 * nature(m.c, i, 'pass'); if (packed > 1) v += Math.min(1, Math.abs(tz - b.z) / 8) * .07; if (up && cross) v += .02 + .12 * L.trick; }   // they are all over here: change sides, or hang one up
      if (q.input.buttons & BTN.CALL && safe > .15) v += .6; if (q.slot >= 0 && !gk) v += .035;                               // look for the person playing with you
      if (b.prev === j && br.got < 40 && (q.x - p.x) * d > .5 && q.vx * d > 2.5) v += .2; else if (q.vx * d > 4 && o > 1.6) v += .05;                           // give and go
      if (full && o > 2.4 && !gk) v += .12;                                                                       // somebody with time to wind it up
      if (b.prev === j && br.got < 40 && (q.x - p.x) * d < 0) v -= .1;                                            // but not ping-pong
      let py = atan2(tz - p.z, tx - p.x);
      if (l < .9 && !gk && Math.abs(b.z) > .8 && L.mistake < .4) {                                                      // round the corner off the boards
        const w = Math.sign(b.z) * (PITCH.halfW - .13), mz = 2 * w - tz, bx = b.x + (tx - b.x) * (w - b.z) / (mz - b.z), l2 = Math.min(lane(m, b.x, b.z, bx, w), lane(m, bx, w, tx, tz));
        if (l2 > .75 && hyp(tx - b.x, mz - b.z) < 14) { const vb = .72 * clamp(o / 2.4, .25, 1) * (worth(m, tx, tz) + .2) + .05; if (vb > v) { v = vb; up = false; py = atan2(mz - p.z, tx - p.x); } }
      }
      v += (rand(br) - .5) * L.mistake * .5; if (v > pv) { pv = v; pj = j; lob = up; pyaw = py; hard = clamp(Math.round(2 + D * .7 + (l < 1 ? 5 : 0)), 3, 18); }
    }
    /* carry */
    const settle = near > 1.5 && br.got < DEFEND.settle ? .12 * (1 - br.got / DEFEND.settle) : 0;                      // nobody on you: take a look first
    const carry = worth(m, p.x + d * 1.5, p.z) + .2 + settle + .05 * nature(m.c, i, 'skill') + clamp((near - 1.2) * .06, -.1, .16) - Math.max(0, br.got - 170) * .002, slip = rand(br) < L.mistake;
    if (gd < 15 && relaxedShot > L.shoot * (1 - .2 * nature(m.c, i, 'shot')) * (p.fx === BOOT ? .6 : 1) && (relaxedShot * 1.25 + .1 > pv || slip)) { 
      const show = L.trick * (1 + nature(m.c, i, 'skill')); if (near < 2.5 && near > .9 && p.cool === 0 && gd > 3 && lane(m, b.x, b.z, d * PITCH.halfL, 0) < 1 && rand(br) < show) { br.fake = true; press(m, BTN.SHOOT, 9, shotYaw(m)); return; }   // somebody is throwing himself in the way: let him
      const pw = clamp(Math.round(9 + gd * 1.3 + rand(br) * 8), 10, 33); press(m, BTN.SHOOT, pw, shotYaw(m) + err); return; }
    if (pj >= 0 && pv > carry && !slip) { press(m, lob ? BTN.LOB : BTN.PASS, lob ? 5 : hard, pyaw + err); return; }
    if (trick(m, near)) return;
  }
  /* where to take it */
  const yaw = heading(m, near);
  br.yaw = br.got < 2 ? yaw : turnTo(br.yaw, yaw, .11);                                                     // knows where he is off to as it arrives; after that, no wriggling
  out.mx = cos(br.yaw); out.mz = sin(br.yaw);
  const ahead = openness(m, p.x + out.mx * 3, p.z + out.mz * 3, 4); if (near > 2 && ahead > 2.4 && p.stamina > .3 && gd > 5 && L.sprint > .3) out.buttons |= BTN.SPRINT; else if (near < 1.7) out.buttons |= BTN.CLOSE;
}

/** The best way to run with the ball from here: goalwards, into room, not through your own people, and no needless changes of mind. */
export function heading(m: Mind, near: number): number {
  const { s, br, i, team, d } = m, p = s.players[i]; let best = -99, yaw = br.yaw; const speed = near < 1.7 ? 1.3 : 2.4;
  for (let k = 0; k < 14; k++) {
    const a = k / 14 * Math.PI * 2, c = cos(a), z = sin(a), x1 = p.x + c * speed, z1 = p.z + z * speed; if (Math.abs(x1) > 14.2 || Math.abs(z1) > 7.8) continue;
    const goalward = cos(angDiff(a, atan2(-p.z * .9, d * PITCH.halfL - p.x))), o = Math.min(openness(m, x1, z1, 3), openness(m, p.x + c * speed * .5, p.z + z * speed * .5, 3) + .3);
    let crowd = 0; for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (j !== i) crowd += Math.max(0, 2.6 - hyp(s.players[j].x - x1, s.players[j].z - z1)); // not through your own people
    const v = goalward * .95 - crowd * .5 + o * (near < 2 ? 1.15 : .75) + cos(angDiff(a, br.yaw)) * .55 - Math.max(0, Math.abs(z1) - 6.2) * .5 - Math.max(0, Math.abs(x1) - 12) * .7; if (v > best) { best = v; yaw = a; }
  }
  return yaw;
}
const d2yaw = (m: Mind) => (m.d > 0 ? 0 : Math.PI);
const MENU: [number, 'f' | 'b' | 'none' | 'side', '' | 'sprint' | 'close'][] = [
  [.17, 'side', ''], [.17, 'side', 'close'], [.16, 'side', 'sprint'], [.12, 'b', 'sprint'], [.09, 'b', ''], [.07, 'b', 'close'], [.07, 'f', 'sprint'], [.07, 'f', 'close'], [.04, 'none', ''], [.04, 'none', 'sprint'],
];
/** Pick a move for the situation: somebody close and in front, room behind him. */
function trick(m: Mind, near: number): boolean {
  const { s, br, i, L, out } = m, p = s.players[i], f = (1 - m.team) * TEAM_SIZE; if (p.cool > 0 || p.act !== Act.Run) return false; let o = -1, D = 9; const show = L.trick * clamp(1 + 1.1 * nature(m.c, i, 'skill'), .2, 2.1);   // some people cannot help themselves
  for (let j = f; j < f + TEAM_SIZE; j++) { const e = hyp(s.players[j].x - p.x, s.players[j].z - p.z); if (e < D) { D = e; o = j; } }
  const w = boards(p.x, p.z); if (w.d < WALL.near && D < 2.6 && hyp(p.vx, p.vz) > 2.8 && Math.abs(angDiff(p.face, d2yaw(m))) < 1.5 && rand(br) < show * .45) { m.out.mx = clamp(p.vx * .1 + w.x, -1, 1); m.out.mz = clamp(p.vz * .1 + w.z, -1, 1); m.out.buttons |= BTN.SKILL; return true; }
  if (o < 0 || isKeeper(o)) return false; const q = s.players[o], a = angDiff(p.face, atan2(q.z - p.z, q.x - p.x));
  if (near > 2.6 || near < .75 || Math.abs(a) > 1.1) { if (near > 5 && rand(br) < show * .06) return flick(m, 'none', rand(br) < .3 ? 'close' : ''); return false; }
  if (Math.abs(a) < .55 && D < 2.1 && gate(q) && rand(br) < show * (.5 + L.read)) return flick(m, 'f', '');               // the gate is open
  if (rand(br) > show * (q.act === Act.Tackle ? 1.8 : 1.1)) return false; const jock = q.input.buttons & BTN.CLOSE, away = a > 0 ? 'l' : 'r'; let r = rand(br);
  if (!jock && D < 2.2 && rand(br) < .2) return flick(m, 'f', rand(br) < .6 ? 'sprint' : 'close');                       // coming at you: over his head
  for (const [w, f, mod] of MENU) if ((r -= w) < 0) return jock && f === 'f' ? flick(m, away, 'close') : flick(m, f === 'side' ? away : f, mod);
  return false;
}
function flick(m: Mind, f: 'f' | 'b' | 'l' | 'r' | 'none', mod: '' | 'sprint' | 'close'): boolean {
  if (!SKILLS.some(k => k.flick === f && k.mod === mod)) return false; const p = m.s.players[m.i], o = m.out, a = p.face + (f === 'b' ? Math.PI : f === 'r' ? Math.PI / 2 : f === 'l' ? -Math.PI / 2 : 0);
  if (f !== 'none') { o.ax = cos(a); o.az = sin(a); } o.buttons |= BTN.SKILL | (mod === 'sprint' ? BTN.SPRINT : mod === 'close' ? BTN.CLOSE : 0); o.mx = cos(p.face); o.mz = sin(p.face); return true;
}
