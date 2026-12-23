// Match HUD. Everything is created once; per frame we only move transforms and write values that changed.
import { Act, Phase, type MatchConfig, type MatchState, type SimEvent, type Team } from '../../shared/types.ts';
import { HEAT_MAX, OUTFIELD, PITCH, TICK, teamOf } from '../../shared/constants.ts';
import { SKILLS } from '../../shared/content/skills.ts';
import { POWERUPS, SUPERS } from '../../shared/content/powerups.ts';
import type { InputManager } from '../input/types.ts';
import type { Hud, HudContext, Project, SlotDevice } from './api.ts';
import { profile } from '../profile.ts';
import { QUICK_CHAT } from './content/chat.ts';
import { Lessons } from './lessons.ts';
import { crest, powerIcon, torn } from './art.ts';
import { h, html } from './kit.ts';
import { head3d } from './heads.ts';
import { FirstMatch } from './tips.ts';

export const inkOn = (bg: string) => { const n = parseInt(bg.slice(1), 16) || 0; return (n >> 16 & 255) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 > 135 ? '#14110f' : '#f3ead6'; };
const first = (n: string) => (n === 'The Other Dave' ? 'Other Dave' : n.split(' ')[0]);
/** Writes through only when the value is new. */
class Cell { private v: unknown; constructor(private f: (v: any) => void) {} set(v: unknown) { if (v !== this.v) { this.v = v; this.f(v); } } }
const text = (e: HTMLElement) => new Cell(v => { e.textContent = v; }), cssv = (e: HTMLElement, k: string) => new Cell(v => { e.style.setProperty(k, v); }), cls = (e: HTMLElement, k: string) => new Cell(v => { e.classList.toggle(k, !!v); });
interface Mover { el: HTMLElement; on: boolean; x: number; y: number; }
const place = (m: Mover, on: boolean, x = 0, y = 0) => { if (on !== m.on) { m.on = on; m.el.style.visibility = on ? 'visible' : 'hidden'; } if (on && !(Math.abs(x - m.x) <= .2 && Math.abs(y - m.y) <= .2)) { m.x = x; m.y = y; m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } };
interface Panel { el: HTMLElement; slot: number; face: Cell; name: Cell; stam: Cell; low: Cell; pow: Cell; powOn: Cell; heat: Cell; send: Cell; hint: Cell; hot: Cell; chain: Cell; left: Cell; calling: Cell; callEl: HTMLElement; callT: number; long: number; glyphs: () => void; }
interface Tag { m: Mover; name: Cell; col: Cell; kind: Cell; full: Cell; w: number; h: number; /** Pushed this far sideways to clear a neighbour, px, now and wanted. */ dx: number; to: number; line: Cell; }

export class MatchHud implements Hud {
  readonly root: HTMLElement; private key = ''; private cfg: MatchConfig | null = null; private devs = new Map<number, string>(); lessons: Lessons | null = null; /** Duel: see LobbyState.claim. */ claim = -1;
  private score: Cell[] = []; private heat: Cell[] = []; private ready: Cell[] = []; private heatEl: HTMLElement[] = []; private scoreEl: HTMLElement[] = []; private clock!: Cell; private note!: Cell; private warn!: Cell; private count!: Cell; private countEl!: HTMLElement;
  private panels: Panel[] = []; private tags: Tag[] = []; private arrows: Mover[] = []; private arrowRot: Cell[] = []; private next: Mover[] = []; private tip: FirstMatch | null = null; private chats: { m: Mover; body: number; t: number }[] = [];
  private banner!: HTMLElement; private bannerT = 0; private radar: HTMLCanvasElement | null = null; private film!: Cell; private o = { x: 0, y: 0 }; private frame = 0;
  constructor(private input: InputManager, private pauseTap: () => void) {
    this.root = document.getElementById('hud') ?? document.body.appendChild(h('div', { id: 'hud' })); this.root.hidden = true; input.onChange(() => this.glyphs());
  }
  scoreText() { const a = this.scoreEl, c = this.cfg; return c && a.length ? `${c.teams[0].short} ${a[0].textContent}, ${c.teams[1].short} ${a[1].textContent}.` : ''; }
  setVisible(v: boolean) { this.root.hidden = !v; }
  setDevices(d: readonly SlotDevice[]) { this.devs = new Map(d.map(x => [x.slot, x.deviceId])); this.key = ''; }
  glyphs() { this.panels.forEach(p => p.glyphs()); this.tags.forEach(t => t.full.set('')); this.tip?.redraw([...this.devs.values()][0] ?? ''); this.lessons?.draw(); }

  private build(c: MatchConfig, slots: readonly number[]) {
    this.cfg = c; this.root.replaceChildren(); this.score = []; this.heat = []; this.ready = []; this.heatEl = []; this.scoreEl = []; this.panels = []; this.tags = []; this.arrows = []; this.arrowRot = []; this.next = []; this.chats = []; this.bannerT = 0;
    const side = (t: Team) => { const k = c.teams[t].kit, s = h('b.hs', null, '0'), bar = h('div.heat', { style: `--k:${k.primary}` }, h('i'), h('em', null, 'Full Send')); this.score.push(text(s)); this.scoreEl.push(s); this.heat.push(cssv(bar, '--v')); this.ready.push(cls(bar, 'full')); this.heatEl.push(bar);
      const plate = h('div.ht', { style: `background:${k.primary};color:${inkOn(k.primary)};clip-path:${torn(t + 200, t ? 'r' : 'l', .5, 14)}` }, html(crest(k.crest)), h('span', null, c.teams[t].short)); return h('div.hside' + (t ? '.r' : '.l'), null, h('div.hrow', null, t ? [s, plate] : [plate, s]), bar); };
    const ck = h('div.hc', null, h('b'), h('span')); this.clock = text(ck.children[0] as HTMLElement); this.note = text(ck.children[1] as HTMLElement); const bug = h('div.bug', null, side(0), ck, side(1));
    const warn = h('div.warn.sten'); this.warn = new Cell(v => { warn.textContent = v; warn.hidden = !v; }); this.countEl = h('div.count.big'); this.count = text(this.countEl); this.banner = h('div.banner', { hidden: true });
    const world = h('div.world'); for (let i = 0; i < OUTFIELD; i++) { const g = h('i'), n = h('span'), b = h('b', null, g, n), ld = h('s'), e = h('div.nt', null, ld, b); world.append(e); const tag: Tag = { m: { el: e, on: true, x: 0, y: 0 }, name: new Cell(v => { n.textContent = v; tag.w = 0; }), col: cssv(e, '--c'), kind: new Cell(v => { e.dataset.k = v; tag.w = 0; }), full: new Cell(v => { g.innerHTML = v; e.classList.toggle('full', !!v); tag.w = 0; }), w: 0, h: 0, dx: 0, to: 0, line: new Cell(v => { ld.style.cssText = v; }) }; this.tags.push(tag); }
    slots.forEach(sl => { const col = this.color(sl); const a = h('div.oa', { style: `--c:${col}`, html: '<svg viewBox="0 0 40 40"><path d="M37 20L10 36l6-16-6-16z" fill="var(--c)" stroke="#14110f" stroke-width="3.500" stroke-linejoin="round"/></svg>' }); world.append(a); this.arrows.push({ el: a, on: true, x: 0, y: 0 }); this.arrowRot.push(cssv(a, '--r')); const n = h('div.nx', { style: `--c:${col}`, html: '<svg viewBox="0 0 24 16"><path d="M3 3l9 9 9-9" fill="none" stroke="#14110f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 3l9 9 9-9" fill="none" stroke="var(--c)" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/></svg>' }); world.append(n); this.next.push({ el: n, on: true, x: 0, y: 0 }); });
    for (let i = 0; i < 3; i++) { const e = h('div.wc'); world.append(e); this.chats.push({ m: { el: e, on: true, x: 0, y: 0 }, body: -1, t: 0 }); }
    const touch = slots.length === 1 && this.input.device(this.devs.get(slots[0]) ?? '')?.kind === 'touch', list = slots.map(sl => ({ sl, t: c.controllers.find(k => k.slot === sl)?.team ?? 0 }));
    const box = [h('div.pl0'), h('div.pl1')]; list.forEach(({ sl, t }, i) => { const p = this.panel(sl, c); this.panels.push(p); box[slots.length < 2 ? 0 : new Set(list.map(x => x.t)).size > 1 ? t : i % 2].append(p.el); });
    const pause = h('button.hpz', { 'aria-label': 'Pause', html: '<i></i><i></i>', onclick: () => this.pauseTap() }); this.radar = profile.settings.radar ? h('canvas.radar', { width: 200, height: 120 }) as HTMLCanvasElement : null; if (this.radar) this.radar.width = 200, this.radar.height = 120;
    this.root.className = `n${slots.length}${touch ? ' touch' : ''}`; this.film = cls(this.root, 'film'); this.root.append(world, bug, ...box, warn, this.countEl, this.banner, pause, ...(this.radar ? [this.radar] : [])); if (this.lessons) this.root.append(this.lessons.el);
    this.tip?.close(); this.tip = slots.length === 1 && c.mode !== 'training' && profile.seen('matches') <= 2 ? new FirstMatch(this.input) : null; if (this.tip) this.root.append(this.tip.el);
  }
  private color(slot: number) { return this.cfg!.controllers.find(k => k.slot === slot)?.color ?? '#ffd23f'; }
  private panel(slot: number, c: MatchConfig): Panel {
    const dev = this.devs.get(slot), many = c.controllers.length > 1, def = c.controllers.find(k => k.slot === slot), team = def?.team ?? 0; const nm = h('b'), stam = h('div.stam', null, h('i')), pw = h('div.pw0', { hidden: true }), send = h('div.snd'), hint = h('div.hints'), heat = h('div.mt', null, h('i')), face = h('div.face'), chain = h('u'), word = h('b'), call = h('div.call', null, word, chain, h('i'));
    const el = h('div.panel', { style: `--c:${this.color(slot)}` }, call, h('div.pm', null, face, h('div.pi', null, h('div.pn0', null, many ? h('u', null, def?.name ?? '') : null, nm), heat, stam, send), pw), hint); let powV = -1, hintV = '';
    const icons = () => { pw.hidden = powV < 0; pw.innerHTML = powV >= 0 ? powerIcon(powV) + `<span class="pg">${this.input.glyph('power', dev)}</span>` : ''; pw.style.setProperty('--pc', powV >= 0 ? POWERUPS[powV].color : 'transparent'); };
    const hints = () => { hint.innerHTML = hintV ? hintV.split('|').map(x => { const [a, t] = x.split(':'); return `<span>${this.input.glyph(a as any, dev)}${t}</span>`; }).join('') : ''; }, snd = () => { send.innerHTML = this.input.glyph('super', dev) + '<b>Full Send</b>'; }; snd();
    return { el, slot, face: new Cell(v => { face.replaceChildren(head3d(c.lineup[v].look, c.teams[team].kit)); }), name: text(nm), stam: cssv(stam, '--v'), low: cls(stam, 'low'), pow: new Cell(v => { powV = v; icons(); }), powOn: cls(pw, 'live'), heat: cssv(heat, '--v'), send: cls(el, 'full'), hint: new Cell(v => { hintV = v; hints(); }), hot: cls(el, 'has'), chain: text(chain), left: cssv(call, '--v'), calling: cls(call, 'on'), callEl: word, callT: 0, long: 1, glyphs: () => { icons(); hints(); snd(); } };
  }

  update(s: MatchState, c: MatchConfig, slots: readonly number[], dt: number, project: Project, ctx?: HudContext) {
    const k = c.id + slots.join() + c.controllers.map(x => x.slot + x.name).join(); if (k !== this.key) { this.key = k; this.build(c, slots); } this.frame++;
    const film = !!ctx?.cinematic, sending = s.ball.superT > 0 || s.players.some(p => p.act === Act.FullSend), /* the name of it wants the bottom of the screen to itself */ W = innerWidth, H = innerHeight, o = this.o, set = profile.settings; this.film.set(film);
    for (const t of [0, 1] as const) { this.score[t].set(s.score[t]); this.heat[t].set((Math.round(s.heat[t] / HEAT_MAX * 100) / 100).toString()); this.ready[t].set(s.heat[t] >= HEAT_MAX); }
    const left = c.seconds ? Math.max(0, c.seconds - s.clock / TICK) : s.clock / TICK, sec = c.seconds ? Math.ceil(left) : Math.floor(left);
    this.clock.set(s.golden && c.mode !== 'golden' ? 'GOLD' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`); this.note.set(c.mode === 'training' ? 'Training' : s.golden ? 'Next goal' : c.target ? `First to ${c.target}` : c.mode === 'panna' ? 'Panna' : 'Most goals');
    this.warn.set(this.claim > 0 ? `They dropped out. Yours in ${this.claim}` : this.claim === 0 && ctx?.online ? 'They are gone. Pause to take the win' : ctx?.status === 'reconnecting' ? 'Reconnecting' : ctx?.online && (ctx.ping ?? 0) > 180 ? `Slow line, ${Math.round(ctx.ping!)} ms` : ctx?.status === 'lost' ? 'Connection lost' : '');
    const kick = s.phase === Phase.Kickoff && !film; this.countEl.hidden = !(kick || (s.phase === Phase.Play && s.phaseT < 34 && s.clock < 40)); if (kick) this.count.set('Ready'); else if (s.phase === Phase.Play) this.count.set('Go'); 
    // people: names over whoever this screen is playing, and over others only when asked for
    const up: Tag[] = [];
    for (let i = 0; i < OUTFIELD; i++) {
      const p = s.players[i], tag = this.tags[i], ctl = s.controls.find(q => q.body === i), def = ctl && c.controllers.find(q => q.slot === ctl.slot), local = !!ctl && slots.includes(ctl.slot), mate = slots.some(sl => c.controllers.find(q => q.slot === sl)?.team === teamOf(i));
      const show = !film && (local || set.playerMarkers === 'all' || (set.playerMarkers === 'team' && mate)) && project(p.x, p.y + 1.98, p.z, o) && o.x > -20 && o.x < W + 20 && o.y > -20 && o.y < H + 20;
      if (!show) { place(tag.m, false); tag.dx = tag.to = 0; continue; } tag.kind.set(local ? 'me' : def ? 'hu' : 'bot'); tag.col.set(def?.color ?? c.teams[teamOf(i)].kit.primary); tag.name.set(def && slots.length > 1 && local ? `P${slots.indexOf(ctl!.slot) + 1}` : def && c.controllers.length > 1 ? def.name : first(c.lineup[i].name));
      tag.full.set(local && s.heat[teamOf(i)] >= HEAT_MAX ? this.input.glyph('super', this.devs.get(ctl!.slot)) : ''); tag.m.x = o.x; tag.m.y = o.y; up.push(tag);
    }
    this.stack(up, dt);
    slots.forEach((sl, n) => {
      const ctl = s.controls.find(q => q.slot === sl), pn = this.panels[n]; if (!ctl || !pn) { place(this.arrows[n], false); place(this.next[n], false); return; } const p = s.players[ctl.body], def = c.controllers.find(q => q.slot === sl), has = s.ball.owner === ctl.body, tm = teamOf(ctl.body), full = s.heat[tm] >= HEAT_MAX, foe = s.ball.owner >= 0 && teamOf(s.ball.owner) !== tm;
      const seen = project(p.x, p.y + 1, p.z, o), m = 34, off = !film && (!seen || o.x < 0 || o.x > W || o.y < 0 || o.y > H); if (off) { let dx = o.x - W / 2, dy = o.y - H / 2; if (!seen) { dx = -dx; dy = -dy; } const q = Math.min((W / 2 - m) / Math.abs(dx || 1), (H / 2 - m) / Math.abs(dy || 1)); place(this.arrows[n], true, W / 2 + dx * q, H / 2 + dy * q); this.arrowRot[n].set(Math.atan2(dy, dx).toFixed(2) + 'rad'); } else place(this.arrows[n], false);
      const q = ctl.next >= 0 && !has && def?.scope === 'team' ? s.players[ctl.next] : null, nx = !!q && !film && !s.controls.some(k => slots.includes(k.slot) && Math.hypot(s.players[k.body].x - q.x, s.players[k.body].z - q.z) < 1.5) && project(q.x, q.y + 1.94, q.z, o) && !up.some(t => Math.abs(t.m.x - o.x) < t.w / 2 + 18 && Math.abs(t.m.y - o.y) < t.h + 26); place(this.next[n], nx, o.x, o.y);
      pn.face.set(ctl.body); pn.heat.set((Math.round(s.heat[tm] / HEAT_MAX * 50) / 50).toString()); pn.name.set(first(c.lineup[ctl.body].name)); pn.stam.set((Math.round(p.stamina * 50) / 50).toString()); pn.low.set(p.stamina < .25); pn.pow.set(p.held >= 0 ? p.held : p.fx); pn.powOn.set(p.held < 0 && p.fx >= 0); pn.send.set(full); pn.hot.set(has);
      const run = p.comboT > 0 && p.combo > 1; if (!run) pn.long = 1; else pn.long = Math.max(pn.long, p.comboT); pn.callT -= dt; pn.chain.set(run ? `x${p.combo}` : ''); pn.left.set(run ? (Math.round(p.comboT / pn.long * 30) / 30).toString() : '0'); pn.calling.set(!film && (run || pn.callT > 0)); if (pn.callT <= 0 && pn.callEl.textContent) pn.callEl.textContent = run ? 'Chain' : '';
      if (this.tip) this.tip.update(s, ctl.body, this.devs.get(sl) ?? '', dt, film || sending || set.hints === false || s.phase !== Phase.Play);
      const kb = this.input.device(this.devs.get(sl) ?? '')?.kind, teach = set.hints !== false && profile.seen('matches') <= 4 && c.mode !== 'training' && kb !== 'touch' && !film && !sending && !this.tip?.showing;
      pn.hint.set(!teach ? '' : has ? 'pass:Pass|shoot:Shoot|aim:Skill' : foe ? 'shoot:Tackle|lob:Slide' + (def?.scope === 'team' ? '|switch:Switch' : '') : def?.scope === 'player' ? 'switch:Call for it' : 'switch:Switch');
    });
    for (const q of this.chats) { if (q.t > 0) q.t -= dt; const p = s.players[q.body], on = q.t > 0 && !!p && project(p.x, p.y + 2.55, p.z, o); place(q.m, on, o.x, o.y); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.banner.hidden = true;
    if (this.radar && this.frame % 2 === 0) this.map(s, c, slots); this.lessons?.update(s, slots, dt);
  }
  /** Two names on one spot step apart sideways, each on a short lead back to its owner. Never one on top of the other: nobody can tell whose is whose in a pile. */
  private stack(up: Tag[], dt: number) {
    for (const t of up) { if (!t.w) { const b = t.m.el.lastElementChild as HTMLElement; t.w = b.offsetWidth; t.h = b.offsetHeight; } t.to = 0; } up.sort((a, b) => a.m.x + a.dx * .5 - b.m.x - b.dx * .5);
    for (let k = 0; k < 6; k++) { let any = false; for (let i = 1; i < up.length; i++) for (let j = 0; j < i; j++) { const a = up[j], b = up[i]; if (Math.abs(a.m.y - b.m.y) > Math.max(a.h, b.h) + 3) continue; const o = (a.w + b.w) / 2 + 6 - (b.m.x + b.to - a.m.x - a.to); if (o > .5) { any = true; a.to -= o / 2; b.to += o / 2; } } if (!any) break; }
    const ease = 1 - Math.exp(-dt * 14);
    for (const t of up) {
      const m = t.w / 2 + 4; t.to = Math.min(innerWidth - m, Math.max(m, t.m.x + t.to)) - t.m.x; t.dx += (t.to - t.dx) * (t.m.on ? ease : 1); if (Math.abs(t.dx) < .6) t.dx = 0; const x = t.m.x + t.dx, far = Math.abs(t.dx) > 3, up1 = far ? Math.min(12, Math.abs(t.dx) * .4) : 0, y = t.m.y - up1;
      t.line.set(far ? `display:block;width:${(Math.hypot(t.dx, up1 + 7)).toFixed(0)}px;transform:translateY(-7px) rotate(${Math.atan2(up1 + 7, -t.dx).toFixed(2)}rad)` : ''); t.m.x = t.m.y = NaN; place(t.m, true, x, y);
    }
  }
  private map(s: MatchState, c: MatchConfig, slots: readonly number[]) {
    const cv = this.radar!, g = cv.getContext('2d')!, W = cv.width, H = cv.height, X = (x: number) => W / 2 + x / PITCH.halfL * (W / 2 - 10), Y = (z: number) => H / 2 + z / PITCH.halfW * (H / 2 - 10); g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(20,17,15,.72)'; g.fillRect(0, 0, W, H); g.strokeStyle = '#ece1ca'; g.lineWidth = 2; g.strokeRect(5, 5, W - 10, H - 10); g.beginPath(); g.moveTo(W / 2, 5); g.lineTo(W / 2, H - 5); g.stroke();
    s.players.forEach((p, i) => { const ctl = s.controls.find(q => q.body === i); g.beginPath(); g.arc(X(p.x), Y(p.z), ctl ? 8 : 6, 0, 7); g.fillStyle = c.teams[teamOf(i)].kit.primary; g.fill(); g.lineWidth = 3; g.strokeStyle = ctl && slots.includes(ctl.slot) ? this.color(ctl.slot) : '#14110f'; g.stroke(); }); g.beginPath(); g.arc(X(s.ball.x), Y(s.ball.z), 4, 0, 7); g.fillStyle = '#fff'; g.fill();
  }

  /** Tricks are called in the panel of whoever did them, never over the players' heads. */
  private call(txt: string, body: number, s: MatchState, kind = '', dur = 1.2) {
    const slot = s.controls.find(q => q.body === body)?.slot, p = this.panels.find(x => x.slot === slot); if (!p) return; p.callT = dur; p.callEl.textContent = txt; p.callEl.className = kind;
    if (!profile.settings.reducedMotion) p.callEl.animate([{ transform: 'scale(1.6) rotate(-7deg)' }, { transform: 'none' }], { duration: 120, easing: 'ease-out' });
  }
  private shout(word: string, sub: string, color: string, dur: number, kind = '') {
    this.banner.hidden = false; this.bannerT = dur; this.banner.className = 'banner ' + kind; this.banner.style.setProperty('--k', color); this.banner.style.setProperty('--i', inkOn(color)); this.banner.replaceChildren(h('div.br1', { style: `clip-path:${torn(211, 'tb', .8, 3.5)}` }), h('div.br2', { style: `clip-path:${torn(212, 'tb', .9, 3.5)}` }, h('div.dots')), h('div.bw', null, h('b.big', null, word), sub ? h('span', null, sub) : null));
    if (!profile.settings.reducedMotion) this.banner.animate([{ transform: 'translateX(-60%) rotate(-4deg)', opacity: 0 }, { transform: 'translateX(1.5%) rotate(-1.5deg)', opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }
  private bump(e: HTMLElement | undefined) { if (e && !profile.settings.reducedMotion) e.animate([{ transform: 'scale(1.8) rotate(-8deg)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); }
  learned(e: SimEvent, s: MatchState, c: MatchConfig, slots: readonly number[]) { this.tip?.onEvent(e, e.p >= 0 && (s.controls.some(q => q.body === e.p && slots.includes(q.slot)) || slots.some(sl => c.controllers.find(q => q.slot === sl && q.scope === 'team')?.team === teamOf(e.p)))); }
  scored(e: SimEvent, _s: MatchState, c: MatchConfig) { const t = (e.id === 1 ? 1 : 0) as Team; this.bump(this.scoreEl[t]); this.shout(e.p >= 0 && teamOf(e.p) !== t ? 'Own goal' : 'Goal', '', c.teams[t].kit.primary, .93, 'beat'); }
  onEvent(e: SimEvent, s: MatchState, c: MatchConfig, slots: readonly number[]) {
    if (!this.cfg) return; this.lessons?.onEvent(e, s, slots); const mine = e.p >= 0 && s.controls.some(q => q.body === e.p && slots.includes(q.slot)), nm = e.p >= 0 ? first(c.lineup[e.p]?.name ?? '') : '';
    this.tip?.onEvent(e, mine || (e.p >= 0 && slots.some(sl => c.controllers.find(q => q.slot === sl && q.scope === 'team')?.team === teamOf(e.p)))); // control may already be with the receiver
    switch (e.k) {
      case 'goal': { const t = (e.id === 1 ? 1 : 0) as Team, own = e.p >= 0 && teamOf(e.p) !== t; this.bump(this.scoreEl[t]); this.shout(own ? 'Own goal' : 'Goal', own ? `${nm} would like that back` : `${nm}${e.q >= 0 ? `, from ${first(c.lineup[e.q].name)}` : ''}. ${['Dave saw it late.', 'Dave blames the sun.', 'Dave is fine.', 'Not a word from Dave.', 'Dave got a hand to nothing.'][(s.score[0] * 3 + s.score[1]) % 5]}`, c.teams[t].kit.primary, 2.3); break; }
      case 'nutmeg': this.call(c.mode === 'panna' ? 'Panna +1' : 'Through the legs', e.p, s, 'hot', 1.6); if (e.q >= 0) this.call('Megged', e.q, s, 'hot'); if (c.mode === 'panna') this.bump(this.scoreEl[teamOf(e.p)]); break;
      case 'skill': if (mine && e.v < 1 && SKILLS[e.id]) this.call(SKILLS[e.id].name, e.p, s); else if (mine && e.q >= 0) this.call('Sold him', e.p, s, 'cool'); break;
      case 'wallpass': if (mine) this.call(e.q === e.p ? 'Wall run' : 'Off the wall', e.p, s, 'cool'); break;
      case 'tackle': if (mine) this.call(e.v >= 1 ? 'Clean slide' : 'Yoink', e.p, s, 'cool'); break;
      case 'pickup': if (mine && POWERUPS[e.id]) this.call(POWERUPS[e.id].name, e.p, s, 'pw'); break;
      case 'tea': this.shout('Tea break', `${c.lineup[e.p]?.name ?? 'Dave'} has gone for a cuppa. Shoot.`, '#c79bff', 1.5, 'small'); break;
      case 'superReady': { const t = (e.id === 1 ? 1 : 0) as Team; this.bump(this.heatEl[t]); for (const p of this.panels) if (c.controllers.find(q => q.slot === p.slot)?.team === t && !profile.settings.reducedMotion) p.el.animate([{ transform: 'scale(1.22) rotate(-3deg)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); break; }
      case 'super': { const d = SUPERS[e.id]; this.shout('Full send', d ? d.name : nm, d?.color ?? '#ff4b1f', 1.05, 'small'); break; }
      case 'over': this.shout('Full time', '', '#ece1ca', 1.6); break;
    }
  }
  chat(body: number, phrase: number) { const q = this.chats.find(x => x.body === body) ?? this.chats.reduce((a, b) => (a.t < b.t ? a : b)); if (!q) return; q.body = body; q.t = 2.4; q.m.el.replaceChildren(h('b', null, QUICK_CHAT[phrase] ?? '')); }
}
