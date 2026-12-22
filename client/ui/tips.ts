// A first match teaches three things, each at the moment it is any use: pass, shoot, and what a full meter is for.
import type { MatchState, SimEvent } from '../../shared/types.ts';
import { HEAT_MAX, attackDir, teamOf } from '../../shared/constants.ts';
import type { GlyphName, InputManager } from '../input/types.ts';
import { profile } from '../profile.ts';
import { h, html } from './kit.ts';

type Id = 'pass' | 'shoot' | 'super';
const TIPS: Record<Id, { word: string; say: string; glyph: GlyphName; ends: SimEvent['k'][] }> = {
  pass: { word: 'Pass', say: 'to whoever you are facing', glyph: 'pass', ends: ['pass', 'lob'] }, shoot: { word: 'Shoot', say: 'hold it, then let go', glyph: 'shoot', ends: ['shot', 'goal'] }, super: { word: 'Full Send', say: 'the meter is full. Spend it', glyph: 'super', ends: ['super'] },
};
const LONG = 7, SHORT = 1.4; // seconds: in all before it gives up, and at least once up, so it never flickers
export class FirstMatch {
  readonly el = h('div.tip', { hidden: true, role: 'status' }); private at: Id | null = null; private up = 0; private spent: Record<Id, number> = { pass: 0, shoot: 0, super: 0 };
  constructor(private input: InputManager) {}
  private open(id: Id) { return !profile.seen('tip-' + id); }
  private finish(id: Id) { if (this.open(id)) profile.see('tip-' + id); if (this.at === id) this.show(null); }
  private show(id: Id | null, dev = '') {
    if (id === this.at) return; this.at = id; this.up = 0; this.el.hidden = !id; const pad = document.getElementById('touch'); if (pad) id ? pad.dataset.tip = id : delete pad.dataset.tip; if (!id) return;
    const t = TIPS[id], touch = this.input.device(dev)?.kind === 'touch'; this.el.replaceChildren(touch ? h('em', null, 'Tap') : html(this.input.glyph(t.glyph, dev), 'g'), h('b', null, t.word), h('span', null, t.say));
  }
  redraw(dev: string) { const id = this.at; if (id) { this.at = null; this.show(id, dev); } }
  get showing() { return !!this.at; }
  onEvent(e: SimEvent, mine: boolean) { if (!mine) return; for (const id in TIPS) if (TIPS[id as Id].ends.includes(e.k)) this.finish(id as Id); }
  update(s: MatchState, body: number, dev: string, dt: number, quiet: boolean) {
    const p = s.players[body], tm = teamOf(body), has = s.ball.owner === body, near = p.x * attackDir(tm);
    const want: Id | null = quiet ? null : has && s.heat[tm] >= HEAT_MAX && this.open('super') ? 'super' : has && this.open('pass') && near < 6 ? 'pass' : has && near > 1 && this.open('shoot') ? 'shoot' : null;
    if (this.at) { this.up += dt; this.spent[this.at] += dt; if (this.spent[this.at] > LONG) return this.finish(this.at); if (!quiet && !want && this.up < SHORT) return; } this.show(want, dev);
  }
  close() { this.show(null); }
}
