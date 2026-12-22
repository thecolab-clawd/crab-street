// One number for how much the crowd should care right now. Rises fast, fades slowly, like people do.
import type { MatchConfig, MatchState, SimEvent } from '../../shared/types.ts';
import { Phase } from '../../shared/types.ts';
import { HEAT_MAX, PITCH, TICK, attackDir, isKeeper, teamOf } from '../../shared/constants.ts';
import { clamp, damp } from './util.ts';

const KICKS: Partial<Record<SimEvent['k'], number>> = { goal: 1, super: .5, nutmeg: .4, save: .4, post: .5, shot: .16, superReady: .22, skill: .08, tackle: .07, tea: .15, power: .08 };
export class Excitement {
  value = .15; private burst = 0;
  onEvent(e: SimEvent) { const k = KICKS[e.k]; if (k) this.burst = Math.min(1, this.burst + k); }
  /** Something only the runtime can see: a near miss, a perfect strike. */
  gasp(k: number) { this.burst = Math.min(1, this.burst + k); }
  update(s: MatchState, c: MatchConfig, dt: number) {
    this.burst *= Math.exp(-dt * (s.phase === Phase.Goal ? .25 : .6)); let base = .12;
    if (s.phase === Phase.Play) {
      const b = s.ball, o = b.owner >= 0 ? b.owner : b.last, t = o >= 0 ? teamOf(o) : 0, reach = PITCH.halfL - b.x * attackDir(t), danger = isKeeper(Math.max(0, o)) ? 0 : clamp(1 - Math.hypot(reach, b.z) / 13);
      const combo = o >= 0 ? clamp(s.players[o].combo / 5) : 0, heat = Math.max(s.heat[0], s.heat[1]) / HEAT_MAX, left = c.seconds ? c.seconds - s.clock / TICK : 1e9;
      const close = Math.abs(s.score[0] - s.score[1]) <= 1 ? 1 : .4, near = c.target ? clamp((Math.max(...s.score) - c.target + 2) / 2) : 0, late = left < 30 ? 1 - left / 30 : 0;
      base += danger * .38 + combo * .12 + heat * .14 + Math.max(near, late, s.golden ? 1 : 0) * .22 * close + (b.superT > 0 ? .4 : 0);
    } else if (s.phase === Phase.Goal) base = .55; else if (s.phase === Phase.Over) base = .6; else if (s.phase === Phase.Intro) base = .3;
    const want = clamp(base + this.burst * .7); this.value += (want - this.value) * damp(want > this.value ? 5 : .7, dt); return this.value;
  }
  reset() { this.value = .15; this.burst = 0; }
}
