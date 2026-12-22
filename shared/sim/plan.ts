// When will each body next play the ball, with what, and how high? The animator winds up for it. A promise, not a guess: what is written here is what the next ticks do.
import { BALL_R, DT, OUTFIELD, teamOf } from '../constants.ts';
import { BTN, Act, Phase } from '../types.ts';
import { angDiff, atan2, hyp } from './math.ts';
import { canPlay } from './contest.ts';
import { foresee } from './flight.ts';
import type { Ctx } from './state.ts';
import { keeperPlan } from './keeper.ts';
import { committed, due } from './strike.ts';
import { CONTACT, TOUCH } from './tune.ts';

const AHEAD = 26, KICKS = BTN.PASS | BTN.LOB | BTN.SHOOT;
export function plan(x: Ctx): void {
  const { s } = x, b = s.ball; if (s.phase !== Phase.Play) { for (const p of s.players) p.meetT = 0; return; }
  for (let i = OUTFIELD; i < s.players.length; i++) keeperPlan(x, i);
  for (let i = 0; i < OUTFIELD; i++) {
    const p = s.players[i]; p.meetT = 0;
    if (committed(p)) { if (b.owner >= 0) continue; p.meetT = Math.max(1, due(p)); p.meetFoot = p.act === Act.Header ? 2 : p.foot; p.meetY = foresee(b, p.meetT - 1).y; continue; }
    const at = CONTACT[p.act]; if (at !== undefined && !p.hit && b.owner === i) { p.meetT = Math.max(1, at - p.actT); p.meetFoot = p.foot; p.meetY = b.y; continue; }
    if (b.owner === i) { if (p.act === Act.Run || p.act === Act.Trap) { p.meetT = Math.max(1, p.touch); p.meetFoot = p.foot ? 0 : 1; p.meetY = BALL_R; } continue; }
    // about to take it down: the same rule as meetBall, looked at ahead of time
    if (b.owner >= 0 || b.superT > 0 || p.noBall > AHEAD || !canPlay(p) || (p.bufT > 0 && p.buf & KICKS)) continue; if (b.target !== i && hyp(p.x - b.x, p.z - b.z) > 3) continue;
    const r = b.target === i ? TOUCH.receiver : b.last >= 0 && teamOf(b.last) !== teamOf(i) && b.kind !== 0 ? TOUCH.opp : TOUCH.reach; let was = hyp(b.x - p.x, b.z - p.z);
    for (let k = 1; k <= AHEAD; k++) {
      const c = foresee(b, k), qx = p.x + p.vx * DT * k, qz = p.z + p.vz * DT * k, d = hyp(c.x - qx, c.z - qz), leaving = d > was - .01; was = d; if (k <= p.noBall || c.y >= TOUCH.height || d > r || (!leaving && d > TOUCH.take && r !== TOUCH.opp)) continue;
      p.meetT = k; p.meetY = c.y; p.meetFoot = c.y > 1.35 ? 2 : angDiff(p.face, atan2(c.z - qz, c.x - qx)) > 0 ? 1 : 0; break;
    }
  }
}
