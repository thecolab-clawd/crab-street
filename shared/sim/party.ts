// After a goal and at full time: the scorer runs for the corner, his friends follow a beat later, the others drift apart.
import { OUTFIELD, TEAM_SIZE, attackDir, teamOf } from '../constants.ts';
import { Act, Phase } from '../types.ts';
import { atan2, clamp, cos, hyp, sin, turnTo } from './math.ts';
import type { Ctx } from './state.ts';

export const party = { mx: 0, mz: 0, v: 0 };
/** Where this body wants to go now. False once it has arrived and may simply be happy, or not. */
export function partySteer(x: Ctx, i: number): boolean {
  const { s } = x, p = s.players[i], t = s.phaseT, team = teamOf(i); party.mx = party.mz = 0; if (i >= OUTFIELD || (s.phase !== Phase.Goal && s.phase !== Phase.Over)) return false;
  let tx: number, tz: number, look = 0;
  if (p.act === Act.Celebrate) {
    const lead = s.scorer >= 0 && s.scorer < OUTFIELD && teamOf(s.scorer) === team ? s.scorer : team * TEAM_SIZE, q = s.players[lead], d = attackDir(team);
    if (i === lead) { if (t > 110) return false; tx = d * 11.4; tz = q.z < 0 ? -6 : 6; party.v = 6; }
    else {
      let k = 0; for (let j = team * TEAM_SIZE; j < i; j++) if (j !== lead) k++;
      if (t < 14 + k * 13) return false;                                       // the penny drops at different times
      const a = atan2(-q.z, -q.x) + (k ? -.85 : .85); tx = q.x + cos(a) * 1.75; tz = q.z + sin(a) * 1.75; party.v = 5.6; look = atan2(q.z - p.z, q.x - p.x);
    }
  } else if (p.act === Act.Dejected) {
    const k = i % TEAM_SIZE; if (t < 20 + k * 16) return false; tx = attackDir(team) * -(4 + (k === 1 ? 3 : 0)); tz = (k - 1) * 4.4; party.v = 1.6;
  } else return false;
  const dx = clamp(tx, -13.6, 13.6) - p.x, dz = clamp(tz, -7, 7) - p.z, D = hyp(dx, dz);
  if (D < .35) { if (p.hit === 0) { p.hit = 1; if (p.act === Act.Celebrate) p.actT = 0; } if (look) p.face = turnTo(p.face, look, .12); return false; } // the routine starts on arrival
  const v = Math.min(1, D / .9); party.mx = dx / D * v; party.mz = dz / D * v; return true;
}
