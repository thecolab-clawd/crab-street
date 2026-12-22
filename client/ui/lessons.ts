// The training card: counts match events against the current drill, then moves on.
import type { MatchState, SimEvent } from '../../shared/types.ts';
import { teamOf } from '../../shared/constants.ts';
import type { InputManager } from '../input/types.ts';
import type { AppApi } from './api.ts';
import { profile } from '../profile.ts';
import { DRILLS } from './content/drills.ts';
import { SCRIB } from './art.ts';
import { big, h, html } from './kit.ts';

const PAY = 40;
export class Lessons {
  readonly el = h('div.lesson'); private n = 0; private px = NaN; private pz = NaN; private wait = 0; private over = false; private held = new Map<number, number>(); private shown = -1; private heatT = 0;
  constructor(private at: number, private device: string, private input: InputManager, private app: AppApi) { this.draw(); }
  get drill() { return DRILLS[this.at]; }
  setDevice(d: string) { this.device = d; this.draw(); }
  draw() {
    if (this.over) { this.el.replaceChildren(h('div.lc', null, big('That is all'), h('p', null, 'Dave has nothing left to teach you. Play on, or pause to leave.'))); return; }
    const d = this.drill, done = this.wait > 0, n = Math.min(d.need, Math.floor(this.n)); this.shown = n;
    this.el.replaceChildren(h('div.lc' + (done ? '.ok' : ''), null, h('span.sten', null, `Lesson ${this.at + 1} of ${DRILLS.length}`), big(d.name), h('p', null, done ? d.done : d.tell), h('div.lk0', null, d.keys.map(([k, t]) => h('span', null, html(this.input.glyph(k, this.device)), t))), h('div.lp0', null, d.need <= 6 ? Array.from({ length: d.need }, (_, i) => h('i' + (i < n ? '.on' : ''))) : h('u', { style: `--v:${n / d.need}` }), h('b', null, `${n}/${d.need} ${d.unit}`)), done ? html(SCRIB.tick, 'ltick') : null));
  }
  private add(v: number) { if (this.wait > 0 || this.over) return; this.n += v; if (this.n >= this.drill.need) { this.wait = 1.7; this.app.audio.ui('unlock'); if (!profile.data.drills.includes(this.drill.id)) { profile.data.drills.push(this.drill.id); profile.earn(PAY); } this.draw(); } else if (Math.floor(this.n) !== this.shown) this.draw(); }
  onEvent(e: SimEvent, s: MatchState, slots: readonly number[]) {
    const d = this.drill; if (!d || this.over || d.count === 'run' || e.k !== d.count) return; const c = s.controls.find(q => slots.includes(q.slot)); if (!c) return; const tm = teamOf(c.body);
    if (e.k === 'goal') { if (e.id === tm) this.add(1); return; } if (e.k === 'swap') { if (e.id === c.slot) this.add(1); return; } if (e.k === 'skill' && e.v >= 1) return; if (d.alone && e.q !== e.p) return;
    // control may already have moved to the receiver, so accept any body held in the last second
    if (e.p >= 0 && teamOf(e.p) === tm && s.tick - (this.held.get(e.p) ?? -999) < 60) this.add(1);
  }
  update(s: MatchState, slots: readonly number[], dt: number) {
    const c = s.controls.find(q => slots.includes(q.slot)); if (c) { this.held.set(c.body, s.tick); const p = s.players[c.body]; if (!this.over && this.drill.count === 'run') { const m = Math.hypot(p.x - this.px, p.z - this.pz); if (m > 0 && m < 1) this.add(m); } this.px = p.x; this.pz = p.z;
      if (!this.over && this.drill.heat && s.heat[teamOf(c.body)] < 100 && (this.heatT -= dt) <= 0) { this.heatT = 1; this.app.fillHeat?.(teamOf(c.body)); } }
    if (this.wait > 0 && (this.wait -= dt) <= 0) { this.n = 0; if (++this.at >= DRILLS.length) { this.over = true; this.app.audio.ui('unlock'); } this.draw(); }
  }
}
