// A scripted person: decent, late, a bit greedy. Shares no code with the bots, so it is a fair stand-in for someone on a pad.
import { OUTFIELD, PITCH, TEAM_SIZE, attackDir, teamOf } from '../../shared/constants.ts';
import { Act, BTN, Phase, type MatchState, type PlayerInput } from '../../shared/types.ts';
export interface Person { slot: number; skill: number; lag: number; seen: MatchState[]; hold: number; btn: number; ax: number; az: number; wait: number; rnd: number; sw: number; }
export const person = (slot: number, skill = .5): Person => ({ slot, skill, lag: Math.round(18 - 8 * skill), seen: [], hold: 0, btn: 0, ax: 0, az: 0, wait: 0, rnd: slot * 977 + 5, sw: 0 });
const R = (h: Person) => { h.rnd = (Math.imul(h.rnd, 1103515245) + 12345) >>> 0; return (h.rnd >>> 8) / 16777216; };
const q = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 127) / 127;
/** `look` returns a copy of the state; the person acts on what they saw `lag` ticks ago. */
export function play(h: Person, now: MatchState, look: () => MatchState): PlayerInput {
  if (now.tick % 3 === 0 || !h.seen.length) { h.seen.push(look()); if (h.seen.length > h.lag / 3 + 1) h.seen.shift(); }
  const s = h.seen[0], out: PlayerInput = { mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 }, k = now.controls.find(c => c.slot === h.slot); if (!k || now.phase !== Phase.Play) { h.hold = 0; return out; }
  const i = k.body, me = now.players[i], t = teamOf(i), d = attackDir(t), b = s.ball, gx = d * PITCH.halfL; h.wait--;
  const go = (x: number, z: number, sprint: boolean) => { const dx = x - me.x, dz = z - me.z, l = Math.hypot(dx, dz); if (l > .15) { out.mx = dx / l; out.mz = dz / l; } if (sprint && l > 1.5 && me.stamina > .25) out.buttons |= BTN.SPRINT; };
  if (h.hold > 0) { h.hold--; out.buttons |= h.btn; out.mx = q(h.ax); out.mz = q(h.az); return out; }
  const press = (btn: number, n: number, x: number, z: number) => { const l = Math.hypot(x, z) || 1; h.btn = btn; h.hold = n; h.ax = x / l + (R(h) - .5) * .3 * (1.2 - h.skill); h.az = z / l + (R(h) - .5) * .3 * (1.2 - h.skill); h.wait = 16; };
  let foe = 9, fj = -1; for (let j = (1 - t) * TEAM_SIZE; j < (2 - t) * TEAM_SIZE; j++) { const l = Math.hypot(s.players[j].x - me.x, s.players[j].z - me.z); if (l < foe) { foe = l; fj = j; } }
  if (now.ball.owner === i) {
    const gd = Math.hypot(gx - me.x, me.z), side = s.players[OUTFIELD + 1 - t].z > 0 ? -1 : 1; if (h.wait <= 0) {
      if (now.heat[t] >= 100 && gd < 17 && foe > 2) { press(BTN.SUPER, 3, d, 0); return out; }
      if (gd < 8.5 + R(h) * 3) { press(BTN.SHOOT, 12 + Math.floor(R(h) * 16), d * .5, side * .9); return out; }
      if (foe < 1.9 || R(h) < .012) {
        let best = -9, bj = -1; for (let j = t * TEAM_SIZE; j < (t + 1) * TEAM_SIZE; j++) if (j !== i) { let o = 5; for (let f = (1 - t) * TEAM_SIZE; f < (2 - t) * TEAM_SIZE; f++) o = Math.min(o, Math.hypot(s.players[f].x - s.players[j].x, s.players[f].z - s.players[j].z)); const v = o + (s.players[j].x - me.x) * d * .15; if (v > best) { best = v; bj = j; } }
        if (best > 1.6 && R(h) < .6) { press(BTN.PASS, 4 + Math.floor(R(h) * 8), s.players[bj].x - me.x, s.players[bj].z - me.z); return out; }
        if (R(h) < .25 * h.skill) { press(BTN.SKILL, 2, d, 0); out.ax = 0; const a = me.face + (R(h) < .5 ? 1.5 : -1.5); out.ax = q(Math.cos(a)); out.az = q(Math.sin(a)); out.buttons |= BTN.SKILL; h.hold = 0; return out; }
        h.wait = 10;
      }
    }
    let mz = -me.z * .06; if (foe < 3 && fj >= 0) mz += Math.sign(me.z - s.players[fj].z || 1) * .8; out.mx = d; out.mz = mz; const l = Math.hypot(out.mx, out.mz); out.mx /= l; out.mz /= l; if (foe > 2.6) out.buttons |= BTN.SPRINT;
  } else {
    if (now.players[i].held >= 0 && R(h) < .02) out.buttons |= BTN.POWERUP;
    const theirs = b.owner >= 0 && teamOf(b.owner) !== t, own = -d * PITCH.halfL, bd = Math.hypot(b.x - me.x, b.z - me.z);
    if (theirs && bd > 6 && h.sw-- <= 0) { h.sw = 50; out.buttons |= BTN.SWITCH; }
    const pal = now.controls.find(c => c !== k && teamOf(c.body) === t), second = pal && now.ball.target !== i && Math.hypot(b.x - now.players[pal.body].x, b.z - now.players[pal.body].z) + (theirs && (now.players[pal.body].x - b.x) * d > .4 ? 5 : 0) < bd + (theirs && (me.x - b.x) * d > .4 ? 5 : 0); // whoever is still goal side steps up
    if (second && theirs) {                                              // two people share the work: one presses, the other picks up the free man nearest goal
      let far = 99, x = b.x + (own - b.x) * .35, z = b.z * .5; for (let j = (1 - t) * TEAM_SIZE; j < (2 - t) * TEAM_SIZE; j++) if (j !== b.owner) { const f = s.players[j], l = Math.hypot(f.x - own, f.z); if (l < far) { far = l; const e = Math.hypot(own - f.x, f.z) || 1; x = f.x + (own - f.x) / e * 1.2; z = f.z - f.z / e * 1.2; } }
      go(x, z, true);
    } else if (second && b.owner >= 0) go(Math.max(-12, Math.min(12, b.x + d * 5)), me.z > b.z ? Math.min(6, b.z + 5) : Math.max(-6, b.z - 5), true); // find space on the side he is already on
    else if (second && b.owner < 0 && now.ball.target < 0) go(b.x + (own - b.x) * .35, b.z * .4, true);                     // a loose one is his; stay behind it
    else if (second && now.ball.target >= 0 && teamOf(now.ball.target) === t) go(b.x + d * 5, me.z, true);
    else if (theirs) {
      const gl = Math.hypot(own - b.x, b.z) || 1, gap = bd > 2.5 ? .9 : .5; go(b.x + (own - b.x) / gl * gap, b.z - b.z / gl * gap, bd > 2.5); if (bd < 2) out.buttons |= BTN.CLOSE;
      if (bd < 1.25 && h.wait <= 0 && R(h) < .05 + .08 * h.skill) { h.wait = 30; out.buttons = BTN.TACKLE; }
    } else if (b.owner < 0) go(b.x + b.vx * .25, b.z + b.vz * .25, true);
    else go(b.x + d * 5, me.z > 0 ? 3.5 : -3.5, false);
  }
  out.mx = q(out.mx); out.mz = q(out.mz); return out;
}
