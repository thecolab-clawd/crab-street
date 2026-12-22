// The team meter: what pays, and how repeating yourself stops paying.
import { HEAT_MAX, teamOf } from '../constants.ts';
import { SKILLS } from '../content/skills.ts';
import type { Ctx } from './state.ts';
import { emit } from './state.ts';
import { clamp } from './math.ts';
import { HEAT } from './tune.ts';

export function addHeat(x: Ctx, team: number, n: number, by = -1): void {
  const h = x.s.heat, was = h[team]; h[team] = clamp(was + n, 0, HEAT_MAX);
  if (was < HEAT_MAX && h[team] >= HEAT_MAX) emit(x, 'superReady', by, -1, 1, team);
}
/** Left and right versions count as the same trick. */
const family = SKILLS.map(d => SKILLS.findIndex(e => e.name === d.name));
export function payTrick(x: Ctx, i: number, skill: number, watched: boolean): void {
  const p = x.s.players[i], f = family[skill] * 2, n = (p.seen >>> f) & 3;
  p.combo = p.comboT > 0 ? Math.min(p.combo + 1, 20) : 1; p.comboT = HEAT.comboTicks;
  const pay = SKILLS[skill].heat * HEAT.trickScale * HEAT.rep[n] * (watched ? 1 : HEAT.idle) * (1 + HEAT.combo * Math.min(5, p.combo - 1));
  if (n < 3) p.seen = (p.seen + (1 << f)) >>> 0;
  const st = x.s.stats[i]; st.tricks++; st.points += Math.round(pay * 10);
  addHeat(x, teamOf(i), pay * HEAT.gain, i);
  if (p.combo >= 2) emit(x, 'combo', i, -1, p.combo, skill, p);
}
export function reward(x: Ctx, i: number, heat: number): void {
  x.s.stats[i].points += Math.round(heat * 10); addHeat(x, teamOf(i), heat * HEAT.gain, i);
}
