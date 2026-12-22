// When will each body next play the ball, with what, and how high? The animator winds up for it, and a striker leaves the ground for it.
import { BALL_R, DT, GRAVITY, OUTFIELD, PITCH } from '../constants.ts';
import { powerIndex } from '../content/powerups.ts';
import { Act, BTN, Phase } from '../types.ts';
import { angDiff, atan2, hyp } from './math.ts';
import { canPlay } from './contest.ts';
import type { Ctx } from './state.ts';
import { CONTACT, TOUCH } from './tune.ts';

const LOOK = 26, fx = new Float64Array(LOOK + 1), fy = new Float64Array(LOOK + 1), fz = new Float64Array(LOOK + 1), BOOTS = powerIndex('hightops');
export function plan(x: Ctx): void {
  const { s } = x, b = s.ball; let ready = false; if (s.phase !== Phase.Play) { for (let i = 0; i < OUTFIELD; i++) s.players[i].meetT = 0; return; }
  for (let i = 0; i < OUTFIELD; i++) {
    const p = s.players[i], due = CONTACT[p.act]; p.meetT = 0;
    if (due !== undefined && !p.hit && b.owner === i) { p.meetT = Math.max(1, due - p.actT); p.meetFoot = p.foot; p.meetY = b.y; continue; }
    if (b.owner === i) { if (p.act === Act.Run || p.act === Act.Trap) { p.meetT = Math.max(1, p.touch); p.meetFoot = p.foot ? 0 : 1; p.meetY = BALL_R; } continue; }
    if (b.owner >= 0 || b.superT > 0 || p.noBall > LOOK || !canPlay(p)) continue;
    const shoot = p.chargeBtn === BTN.SHOOT || (p.bufT > 0 && p.buf === BTN.SHOOT); if (b.target !== i && !shoot && hyp(p.x - b.x, p.z - b.z) > 3) continue;
    if (!ready) {                                                                              // plain flight is near enough over half a second
      ready = true; let px = b.x, py = b.y, pz = b.z, vx = b.vx, vy = b.vy, vz = b.vz; const W = PITCH.halfW - BALL_R;
      for (let k = 0; k <= LOOK; k++) { fx[k] = px; fy[k] = py; fz[k] = pz; px += vx * DT; pz += vz * DT; if (py > BALL_R + .01 || vy > 0) { vy -= GRAVITY * DT; py += vy * DT; if (py < BALL_R) { py = BALL_R; vy = vy < -1.5 ? -vy * .6 : 0; } } else { const v = hyp(vx, vz), q = v > 0 ? Math.max(0, v - (1.15 + .32 * v) * DT) / v : 0; vx *= q; vz *= q; } if (pz > W || pz < -W) { pz = pz > 0 ? 2 * W - pz : -2 * W - pz; vz *= -.74; } }
    }
    const top = shoot ? (p.fx === BOOTS ? TOUCH.moonH : TOUCH.strikeH) : TOUCH.height, r = shoot ? (b.target === i && b.y > .5 ? TOUCH.assist : .72) : b.target === i ? TOUCH.receiver : TOUCH.reach;
    for (let k = 1; k <= LOOK; k++) {
      const qx = p.x + p.vx * DT * k, qz = p.z + p.vz * DT * k; if (fy[k] >= top || hyp(fx[k] - qx, fz[k] - qz) > r) continue;
      p.meetT = k; p.meetY = fy[k]; p.meetFoot = fy[k] > 1.35 ? 2 : angDiff(p.face, atan2(fz[k] - qz, fx[k] - qx)) > 0 ? 1 : 0;
      // he means to hit it and it is above him: go up to meet it, so foot or head is really there when it arrives
      if (shoot && fy[k] > 1.55 && k >= 5 && k <= 13 && p.y === 0) { const T = k * DT, up = Math.min(1.1, fy[k] - 1.35); p.vy = Math.min(6.2, up / T + .5 * GRAVITY * T); }
      break;
    }
  }
}
