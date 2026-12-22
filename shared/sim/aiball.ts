// What a bot does with the ball: weigh a shot, each pass and carrying it, then commit for a moment.
import { HEAT_MAX, OUTFIELD, PITCH, TEAM_SIZE, isKeeper } from '../constants.ts';
import { SKILLS } from '../content/skills.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN } from '../types.ts';
import { lane, openness, press, shotYaw, type Mind } from './ai.ts';
import { angDiff, clamp, hyp, rand, turnTo } from './math.ts';

const TEA = powerIndex('teabreak');
/** Rough chance of scoring from here. */
function chance(m: Mind): number {
  const { s, d, team } = m, b = s.ball, gx = d * PITCH.halfL, dist = hyp(gx - b.x, b.z), k = s.players[OUTFIELD + 1 - team], ang = Math.abs(b.z) / (dist + .1);
  let g = clamp(1.05 - dist * .068, .01, .85) * (1 - ang * .55); const l = lane(m, b.x, b.z, gx, clamp(b.z * .2, -1, 1)); if (l < .6) g *= .45; else if (l < 1) g *= .8;
  if (k.act === Act.KeeperTea) g = Math.min(.95, g * 2.6); else if (Math.abs(k.z - b.z * .15) > .9 || k.act === Act.GetUp || k.act === Act.Fall) g *= 1.5; return g;
}
/** What having the ball at a spot is worth. */
const worth = (m: Mind, x: number, z: number) => { const D = hyp(m.d * PITCH.halfL - x, z * 1.1); return clamp(.62 - D * .026, .02, .6) + (D < 8 ? .12 : 0); };

export function onBall(m: Mind): void {
  const { s, br, i, team, d, L, out } = m, p = s.players[i], b = s.ball; if (p.act === Act.Skill || p.act === Act.FullSend || (p.act >= Act.Pass && p.act <= Act.Bicycle && !p.hit)) return;
  if (br.btnT > 0 || br.aimT > 0) return; // already committed to a kick
  const near = openness(m, p.x, p.z, 6), gd = hyp(d * PITCH.halfL - p.x, p.z);
  if (near < 1.7) br.next--;                 // somebody breathing on you hurries the choice
  for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) if (j !== i && s.players[j].input.buttons & BTN.CALL) { br.next--; break; } // someone is shouting
  if (--br.next <= 0) {
    br.next = L.decide + Math.floor(rand(br) * 5); const err = (rand(br) + rand(br) - 1) * L.err * 1.6;
    if (s.heat[team] >= HEAT_MAX && near > 2.1 && gd < 19 && rand(br) < .6) { press(m, BTN.SUPER, 2, 0); return; }
    /* shoot */
    const xg = chance(m), relaxedShot = xg * (near < 1 ? .75 : 1);
    /* pass: the best friend, honestly rated */
    let pv = -1, pj = -1, lob = false, pyaw = 0, hard = 6;
    for (let j = team * TEAM_SIZE; j <= (team + 1) * TEAM_SIZE; j++) {
      const q = s.players[j < (team + 1) * TEAM_SIZE ? j : OUTFIELD + team], gk = j === (team + 1) * TEAM_SIZE; if (q === p || q.act === Act.Fall || (gk && (b.x * d > -4 || near > 1.4))) continue;
      const D = hyp(q.x - p.x, q.z - p.z), lead = D / 11, tx = clamp(q.x + q.vx * lead, -14, 14), tz = clamp(q.z + q.vz * lead, -7.6, 7.6), l = lane(m, b.x, b.z, tx, tz), o = openness(m, tx, tz, 4);
      let safe = clamp((l - .25) / 1.1, 0, 1) * clamp(o / 2.4, .25, 1) * clamp(1.15 - D * .022, .5, 1), up = false;
      if (safe < .45 && D > 6 && o > 1.8) { safe = .5 * clamp(o / 3, .3, 1); up = true; }                     // over the top
      if (D < 2.5) safe *= .3; let v = safe * (worth(m, tx, tz) + .2 + o * .035) - (1 - safe) * .16; if (gk) v -= .3;
      if (q.input.buttons & BTN.CALL && safe > .15) v += .6; if (q.slot >= 0 && !gk) v += .035;                               // look for the person playing with you
      if (b.prev === j && br.got < 40 && (q.x - p.x) * d > 1 && q.vx * d > 3) v += .16;                           // give and go
      if (b.prev === j && br.got < 40 && (q.x - p.x) * d < 0) v -= .1;                                            // but not ping-pong
      let py = Math.atan2(tz - p.z, tx - p.x);
      if (l < .8 && !gk && Math.abs(b.z) > 2 && L.mistake < .4) {                                                      // round the corner off the boards
        const w = Math.sign(b.z) * (PITCH.halfW - .13), mz = 2 * w - tz, bx = b.x + (tx - b.x) * (w - b.z) / (mz - b.z), l2 = Math.min(lane(m, b.x, b.z, bx, w), lane(m, bx, w, tx, tz));
        if (l2 > .9 && hyp(tx - b.x, mz - b.z) < 14) { const vb = .72 * clamp(o / 2.4, .25, 1) * (worth(m, tx, tz) + .2) + .05; if (vb > v) { v = vb; up = false; py = Math.atan2(mz - p.z, tx - p.x); } }
      }
      v += (rand(br) - .5) * L.mistake * .5; if (v > pv) { pv = v; pj = j; lob = up; pyaw = py; hard = clamp(Math.round(2 + D * .7 + (l < 1 ? 5 : 0)), 3, 18); }
    }
    /* carry */
    const carry = worth(m, p.x + d * 1.5, p.z) + .16 + clamp((near - 1.2) * .06, -.1, .16) - Math.max(0, br.got - 100) * .0022, slip = rand(br) < L.mistake;
    if (gd < 15 && relaxedShot > L.shoot && (relaxedShot * 1.25 + .1 > pv || slip)) { const pw = clamp(Math.round(9 + gd * 1.3 + rand(br) * 8), 10, 33); press(m, BTN.SHOOT, pw, shotYaw(m) + err); return; }
    if (pj >= 0 && pv > carry && !slip) { press(m, lob ? BTN.LOB : BTN.PASS, lob ? 5 : hard, pyaw + err); return; }
    if (trick(m, near)) return;
  }
  /* where to take it */
  let best = -99, yaw = br.yaw; const speed = near < 1.7 ? 1.3 : 2.4;
  for (let k = 0; k < 14; k++) {
    const a = k / 14 * Math.PI * 2, c = Math.cos(a), z = Math.sin(a), x1 = p.x + c * speed, z1 = p.z + z * speed; if (Math.abs(x1) > 14.2 || Math.abs(z1) > 7.8) continue;
    const goalward = Math.cos(angDiff(a, Math.atan2(-p.z * .9, d * PITCH.halfL - p.x))), o = Math.min(openness(m, x1, z1, 3), openness(m, p.x + c * speed * .5, p.z + z * speed * .5, 3) + .3);
    const v = goalward * .95 + o * .75 + Math.cos(angDiff(a, br.yaw)) * .55 - Math.max(0, Math.abs(z1) - 6.2) * .5 - Math.max(0, Math.abs(x1) - 12) * .7; if (v > best) { best = v; yaw = a; }
  }
  br.yaw = turnTo(br.yaw, yaw, .16); out.mx = Math.cos(br.yaw); out.mz = Math.sin(br.yaw);
  const ahead = openness(m, p.x + out.mx * 3, p.z + out.mz * 3, 4); if (near > 2 && ahead > 2.4 && p.stamina > .3 && gd > 5 && L.sprint > .3) out.buttons |= BTN.SPRINT; else if (near < 1.3) out.buttons |= BTN.CLOSE;
}

const MENU: [number, 'f' | 'b' | 'none' | 'side', '' | 'sprint' | 'close'][] = [
  [.17, 'side', ''], [.17, 'side', 'close'], [.16, 'side', 'sprint'], [.12, 'b', 'sprint'], [.09, 'b', ''], [.07, 'b', 'close'], [.07, 'f', 'sprint'], [.07, 'f', 'close'], [.04, 'none', ''], [.04, 'none', 'sprint'],
];
/** Pick a move for the situation: somebody close and in front, room behind him. */
function trick(m: Mind, near: number): boolean {
  const { s, br, i, L, out } = m, p = s.players[i], f = (1 - m.team) * TEAM_SIZE; if (p.cool > 0 || p.act !== Act.Run) return false; let o = -1, D = 9;
  for (let j = f; j < f + TEAM_SIZE; j++) { const e = hyp(s.players[j].x - p.x, s.players[j].z - p.z); if (e < D) { D = e; o = j; } }
  if (o < 0 || isKeeper(o)) return false; const q = s.players[o], a = angDiff(p.face, Math.atan2(q.z - p.z, q.x - p.x));
  if (near > 2.6 || near < .75 || Math.abs(a) > 1.1) { if (near > 5 && rand(br) < L.trick * .06) return flick(m, 'none', rand(br) < .3 ? 'close' : ''); return false; }
  if (rand(br) > L.trick * (q.act === Act.Tackle ? 1.8 : 1.1)) return false; const jock = q.input.buttons & BTN.CLOSE, away = a > 0 ? 'l' : 'r'; let r = rand(br);
  if (Math.abs(a) < .5 && rand(br) < (jock ? .07 : .22)) return flick(m, 'f', '');                                     // feet planted: through the gate
  for (const [w, f, mod] of MENU) if ((r -= w) < 0) return flick(m, f === 'side' ? away : f, mod);
  return false;
}
function flick(m: Mind, f: 'f' | 'b' | 'l' | 'r' | 'none', mod: '' | 'sprint' | 'close'): boolean {
  if (!SKILLS.some(k => k.flick === f && k.mod === mod)) return false; const p = m.s.players[m.i], o = m.out, a = p.face + (f === 'b' ? Math.PI : f === 'r' ? Math.PI / 2 : f === 'l' ? -Math.PI / 2 : 0);
  if (f !== 'none') { o.ax = Math.cos(a); o.az = Math.sin(a); } o.buttons |= BTN.SKILL | (mod === 'sprint' ? BTN.SPRINT : mod === 'close' ? BTN.CLOSE : 0); o.mx = Math.cos(p.face); o.mz = Math.sin(p.face); return true;
}
