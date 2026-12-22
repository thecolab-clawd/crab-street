// Match HUD. Everything is created once; per frame we only move transforms and write values that changed.
import { Phase, type MatchConfig, type MatchState, type SimEvent, type Team } from '../../shared/types.ts';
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

export const inkOn = (bg: string) => { const n = parseInt(bg.slice(1), 16) || 0; return (n >> 16 & 255) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 > 135 ? '#14110f' : '#f3ead6'; };
const first = (n: string) => (n === 'The Other Dave' ? 'Other Dave' : n.split(' ')[0]);
/** Writes through only when the value is new. */
class Cell { private v: unknown; constructor(private f: (v: any) => void) {} set(v: unknown) { if (v !== this.v) { this.v = v; this.f(v); } } }
const text = (e: HTMLElement) => new Cell(v => { e.textContent = v; }), cssv = (e: HTMLElement, k: string) => new Cell(v => { e.style.setProperty(k, v); }), cls = (e: HTMLElement, k: string) => new Cell(v => { e.classList.toggle(k, !!v); });
interface Mover { el: HTMLElement; on: boolean; x: number; y: number; }
const place = (m: Mover, on: boolean, x = 0, y = 0) => { if (on !== m.on) { m.on = on; m.el.style.visibility = on ? 'visible' : 'hidden'; } if (on && (Math.abs(x - m.x) > .2 || Math.abs(y - m.y) > .2)) { m.x = x; m.y = y; m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } };
interface Panel { el: HTMLElement; slot: number; name: Cell; stam: Cell; low: Cell; pow: Cell; powOn: Cell; send: Cell; hint: Cell; hot: Cell; glyphs: () => void; }
interface Pop { el: HTMLElement; t: number; x: number; y: number; z: number; body: number; dur: number; }

export class MatchHud implements Hud {
  readonly root: HTMLElement; private key = ''; private cfg: MatchConfig | null = null; private devs = new Map<number, string>(); lessons: Lessons | null = null; /** Duel: see LobbyState.claim. */ claim = -1;
  private score: Cell[] = []; private heat: Cell[] = []; private ready: Cell[] = []; private heatEl: HTMLElement[] = []; private scoreEl: HTMLElement[] = []; private clock!: Cell; private note!: Cell; private warn!: Cell; private count!: Cell; private countEl!: HTMLElement;
  private panels: Panel[] = []; private tags: { m: Mover; name: Cell; col: Cell; kind: Cell }[] = []; private arrows: Mover[] = []; private arrowRot: Cell[] = []; private next: Mover[] = []; private pops: Pop[] = []; private popAt = 0; private chats: { m: Mover; body: number; t: number }[] = [];
  private banner!: HTMLElement; private bannerT = 0; private radar: HTMLCanvasElement | null = null; private film!: Cell; private o = { x: 0, y: 0 }; private frame = 0;
  constructor(private input: InputManager, private pauseTap: () => void) {
    this.root = document.getElementById('hud') ?? document.body.appendChild(h('div', { id: 'hud' })); this.root.hidden = true; input.onChange(() => this.glyphs());
  }
  scoreText() { const a = this.scoreEl, c = this.cfg; return c && a.length ? `${c.teams[0].short} ${a[0].textContent}, ${c.teams[1].short} ${a[1].textContent}.` : ''; }
  setVisible(v: boolean) { this.root.hidden = !v; }
  setDevices(d: readonly SlotDevice[]) { this.devs = new Map(d.map(x => [x.slot, x.deviceId])); this.key = ''; }
  glyphs() { this.panels.forEach(p => p.glyphs()); this.lessons?.draw(); }

  private build(c: MatchConfig, slots: readonly number[]) {
    this.cfg = c; this.root.replaceChildren(); this.score = []; this.heat = []; this.ready = []; this.heatEl = []; this.scoreEl = []; this.panels = []; this.tags = []; this.arrows = []; this.arrowRot = []; this.next = []; this.pops = []; this.chats = []; this.bannerT = 0;
    const side = (t: Team) => { const k = c.teams[t].kit, s = h('b.hs', null, '0'), bar = h('div.heat', { style: `--k:${k.primary}` }, h('i'), h('em', null, 'Full Send')); this.score.push(text(s)); this.scoreEl.push(s); this.heat.push(cssv(bar, '--v')); this.ready.push(cls(bar, 'full')); this.heatEl.push(bar);
      const plate = h('div.ht', { style: `background:${k.primary};color:${inkOn(k.primary)};clip-path:${torn(t + 200, t ? 'r' : 'l', .5, 14)}` }, html(crest(k.crest)), h('span', null, c.teams[t].short)); return h('div.hside' + (t ? '.r' : '.l'), null, h('div.hrow', null, t ? [s, plate] : [plate, s]), bar); };
    const ck = h('div.hc', null, h('b'), h('span')); this.clock = text(ck.children[0] as HTMLElement); this.note = text(ck.children[1] as HTMLElement); const bug = h('div.bug', null, side(0), ck, side(1));
    const warn = h('div.warn.sten'); this.warn = new Cell(v => { warn.textContent = v; warn.hidden = !v; }); this.countEl = h('div.count.big'); this.count = text(this.countEl); this.banner = h('div.banner', { hidden: true });
    const world = h('div.world'); for (let i = 0; i < OUTFIELD; i++) { const b = h('b'), e = h('div.nt', null, b); world.append(e); this.tags.push({ m: { el: e, on: true, x: 0, y: 0 }, name: text(b), col: cssv(e, '--c'), kind: new Cell(v => { e.dataset.k = v; }) }); }
    slots.forEach(sl => { const col = this.color(sl); const a = h('div.oa', { style: `--c:${col}`, html: '<svg viewBox="0 0 40 40"><path d="M37 20L10 36l6-16-6-16z" fill="var(--c)" stroke="#14110f" stroke-width="3.500" stroke-linejoin="round"/></svg>' }); world.append(a); this.arrows.push({ el: a, on: true, x: 0, y: 0 }); this.arrowRot.push(cssv(a, '--r')); const n = h('div.nx', { style: `--c:${col}`, html: '<svg viewBox="0 0 24 16"><path d="M3 3l9 9 9-9" fill="none" stroke="#14110f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 3l9 9 9-9" fill="none" stroke="var(--c)" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/></svg>' }); world.append(n); this.next.push({ el: n, on: true, x: 0, y: 0 }); });
    for (let i = 0; i < 7; i++) { const e = h('div.wp'); world.append(e); this.pops.push({ el: e, t: 0, x: 0, y: 0, z: 0, body: -1, dur: 1 }); } for (let i = 0; i < 3; i++) { const e = h('div.wc'); world.append(e); this.chats.push({ m: { el: e, on: true, x: 0, y: 0 }, body: -1, t: 0 }); }
    const touch = slots.length === 1 && this.input.device(this.devs.get(slots[0]) ?? '')?.kind === 'touch', list = slots.map(sl => ({ sl, t: c.controllers.find(k => k.slot === sl)?.team ?? 0 }));
    const box = [h('div.pl0'), h('div.pl1')]; list.forEach(({ sl, t }, i) => { const p = this.panel(sl, c); this.panels.push(p); box[slots.length < 2 ? 0 : new Set(list.map(x => x.t)).size > 1 ? t : i % 2].append(p.el); });
    const pause = h('button.hpz', { 'aria-label': 'Pause', html: '<i></i><i></i>', onclick: () => this.pauseTap() }); this.radar = profile.settings.radar ? h('canvas.radar', { width: 200, height: 120 }) as HTMLCanvasElement : null; if (this.radar) this.radar.width = 200, this.radar.height = 120;
    this.root.className = `n${slots.length}${touch ? ' touch' : ''}`; this.film = cls(this.root, 'film'); this.root.append(world, bug, ...box, warn, this.countEl, this.banner, pause, ...(this.radar ? [this.radar] : [])); if (this.lessons) this.root.append(this.lessons.el);
  }
  private color(slot: number) { return this.cfg!.controllers.find(k => k.slot === slot)?.color ?? '#ffd23f'; }
  private panel(slot: number, c: MatchConfig): Panel {
    const dev = this.devs.get(slot), many = c.controllers.length > 1, def = c.controllers.find(k => k.slot === slot); const nm = h('b'), stam = h('div.stam', null, h('i')), pw = h('div.pw0'), send = h('div.snd'), hint = h('div.hints');
    const el = h('div.panel', { style: `--c:${this.color(slot)}` }, h('div.pm', null, pw, h('div.pi', null, h('div.pn0', null, many ? h('u', null, def?.name ?? '') : null, nm), stam)), send, hint); let powV = -1, hintV = '';
    const icons = () => { pw.innerHTML = powV >= 0 ? powerIcon(powV) + `<span class="pg">${this.input.glyph('power', dev)}</span>` : ''; pw.style.setProperty('--pc', powV >= 0 ? POWERUPS[powV].color : 'transparent'); };
    const hints = () => { hint.innerHTML = hintV ? hintV.split('|').map(x => { const [a, t] = x.split(':'); return `<span>${this.input.glyph(a as any, dev)}${t}</span>`; }).join('') : ''; }, snd = () => { send.innerHTML = this.input.glyph('super', dev) + '<b>Full Send</b>'; }; snd();
    return { el, slot, name: text(nm), stam: cssv(stam, '--v'), low: cls(stam, 'low'), pow: new Cell(v => { powV = v; icons(); }), powOn: cls(pw, 'live'), send: cls(send, 'on'), hint: new Cell(v => { hintV = v; hints(); }), hot: cls(el, 'has'), glyphs: () => { icons(); hints(); snd(); } };
  }

  update(s: MatchState, c: MatchConfig, slots: readonly number[], dt: number, project: Project, ctx?: HudContext) {
    const k = c.id + slots.join() + c.controllers.map(x => x.slot + x.name).join(); if (k !== this.key) { this.key = k; this.build(c, slots); } this.frame++;
    const film = !!ctx?.cinematic, W = innerWidth, H = innerHeight, o = this.o, set = profile.settings; this.film.set(film);
    for (const t of [0, 1] as const) { this.score[t].set(s.score[t]); this.heat[t].set((Math.round(s.heat[t] / HEAT_MAX * 100) / 100).toString()); this.ready[t].set(s.heat[t] >= HEAT_MAX); }
    const left = c.seconds ? Math.max(0, c.seconds - s.clock / TICK) : s.clock / TICK, sec = c.seconds ? Math.ceil(left) : Math.floor(left);
    this.clock.set(s.golden && c.mode !== 'golden' ? 'GOLD' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`); this.note.set(c.mode === 'training' ? 'Training' : s.golden ? 'Next goal' : c.target ? `First to ${c.target}` : c.mode === 'panna' ? 'Panna' : 'Most goals');
    this.warn.set(this.claim > 0 ? `They dropped out. Yours in ${this.claim}` : this.claim === 0 && ctx?.online ? 'They are gone. Pause to take the win' : ctx?.status === 'reconnecting' ? 'Reconnecting' : ctx?.online && (ctx.ping ?? 0) > 180 ? `Slow line, ${Math.round(ctx.ping!)} ms` : ctx?.status === 'lost' ? 'Connection lost' : '');
    const kick = s.phase === Phase.Kickoff && !film; this.countEl.hidden = !(kick || (s.phase === Phase.Play && s.phaseT < 34 && s.clock < 40)); if (kick) this.count.set('Ready'); else if (s.phase === Phase.Play) this.count.set('Go'); 
    // people
    for (let i = 0; i < OUTFIELD; i++) {
      const p = s.players[i], tag = this.tags[i], ctl = s.controls.find(q => q.body === i), def = ctl && c.controllers.find(q => q.slot === ctl.slot), local = !!ctl && slots.includes(ctl.slot), mate = slots.some(sl => c.controllers.find(q => q.slot === sl)?.team === teamOf(i));
      const show = !film && (local || !!def || set.playerMarkers === 'all' || (set.playerMarkers === 'team' && mate)) && project(p.x, p.y + 2.12, p.z, o) && o.x > -20 && o.x < W + 20 && o.y > -20 && o.y < H + 20;
      place(tag.m, show, o.x, o.y); if (!show) continue; tag.kind.set(local ? 'me' : def ? 'hu' : 'bot'); tag.col.set(def?.color ?? c.teams[teamOf(i)].kit.primary); tag.name.set(def && (slots.length > 1 || c.controllers.length > 1) ? def.name : first(c.lineup[i].name));
    }
    slots.forEach((sl, n) => {
      const ctl = s.controls.find(q => q.slot === sl), pn = this.panels[n]; if (!ctl || !pn) { place(this.arrows[n], false); place(this.next[n], false); return; } const p = s.players[ctl.body], def = c.controllers.find(q => q.slot === sl), has = s.ball.owner === ctl.body, tm = teamOf(ctl.body), full = s.heat[tm] >= HEAT_MAX, foe = s.ball.owner >= 0 && teamOf(s.ball.owner) !== tm;
      const seen = project(p.x, p.y + 1, p.z, o), m = 34, off = !film && (!seen || o.x < 0 || o.x > W || o.y < 0 || o.y > H); if (off) { let dx = o.x - W / 2, dy = o.y - H / 2; if (!seen) { dx = -dx; dy = -dy; } const q = Math.min((W / 2 - m) / Math.abs(dx || 1), (H / 2 - m) / Math.abs(dy || 1)); place(this.arrows[n], true, W / 2 + dx * q, H / 2 + dy * q); this.arrowRot[n].set(Math.atan2(dy, dx).toFixed(2) + 'rad'); } else place(this.arrows[n], false);
      const q = ctl.next >= 0 && !has && def?.scope === 'team' ? s.players[ctl.next] : null, nx = !!q && !film && project(q.x, q.y + 2.05, q.z, o); place(this.next[n], nx, o.x, o.y);
      pn.name.set(first(c.lineup[ctl.body].name)); pn.stam.set((Math.round(p.stamina * 50) / 50).toString()); pn.low.set(p.stamina < .25); pn.pow.set(p.held >= 0 ? p.held : p.fx); pn.powOn.set(p.held < 0 && p.fx >= 0); pn.send.set(full); pn.hot.set(has);
      const kb = this.input.device(this.devs.get(sl) ?? '')?.kind, teach = set.hints !== false && profile.seen('matches') <= 4 && c.mode !== 'training' && kb !== 'touch' && !film;
      pn.hint.set(!teach ? '' : has ? 'pass:Pass|shoot:Shoot|aim:Skill' : foe ? 'shoot:Tackle|lob:Slide' + (def?.scope === 'team' ? '|switch:Switch' : '') : def?.scope === 'player' ? 'switch:Call for it' : 'switch:Switch');
    });
    for (const p of this.pops) { if (p.t <= 0) continue; p.t -= dt; const e = 1 - p.t / p.dur; if (p.t <= 0 || film || !project(p.x, p.y + 2.5 + (set.reducedMotion ? 0 : e * .7), p.z, o)) { p.el.style.visibility = 'hidden'; continue; } p.el.style.visibility = 'visible'; p.el.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px)`; p.el.style.opacity = e > .75 ? String((1 - e) * 4) : '1'; }
    for (const q of this.chats) { if (q.t > 0) q.t -= dt; const p = s.players[q.body], on = q.t > 0 && !!p && project(p.x, p.y + 2.55, p.z, o); place(q.m, on, o.x, o.y); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.banner.hidden = true;
    if (this.radar && this.frame % 2 === 0) this.map(s, c, slots); this.lessons?.update(s, slots, dt);
  }
  private map(s: MatchState, c: MatchConfig, slots: readonly number[]) {
    const cv = this.radar!, g = cv.getContext('2d')!, W = cv.width, H = cv.height, X = (x: number) => W / 2 + x / PITCH.halfL * (W / 2 - 10), Y = (z: number) => H / 2 + z / PITCH.halfW * (H / 2 - 10); g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(20,17,15,.72)'; g.fillRect(0, 0, W, H); g.strokeStyle = '#ece1ca'; g.lineWidth = 2; g.strokeRect(5, 5, W - 10, H - 10); g.beginPath(); g.moveTo(W / 2, 5); g.lineTo(W / 2, H - 5); g.stroke();
    s.players.forEach((p, i) => { const ctl = s.controls.find(q => q.body === i); g.beginPath(); g.arc(X(p.x), Y(p.z), ctl ? 8 : 6, 0, 7); g.fillStyle = c.teams[teamOf(i)].kit.primary; g.fill(); g.lineWidth = 3; g.strokeStyle = ctl && slots.includes(ctl.slot) ? this.color(ctl.slot) : '#14110f'; g.stroke(); }); g.beginPath(); g.arc(X(s.ball.x), Y(s.ball.z), 4, 0, 7); g.fillStyle = '#fff'; g.fill();
  }

  private pop(txt: string, body: number, s: MatchState, kind = '', dur = .95) { const p = this.pops[this.popAt = (this.popAt + 1) % this.pops.length], q = s.players[body]; if (!p || !q) return; p.t = p.dur = dur; p.x = q.x; p.y = q.y; p.z = q.z; p.body = body; p.el.className = 'wp ' + kind; p.el.replaceChildren(h('b', null, txt)); if (!profile.settings.reducedMotion) p.el.firstElementChild!.animate([{ transform: 'translate(-50%,-50%) scale(1.7) rotate(-9deg)' }, { transform: 'translate(-50%,-50%) scale(1) rotate(-4deg)' }], { duration: 110, easing: 'ease-out' }); }
  private shout(word: string, sub: string, color: string, dur: number, kind = '') {
    this.banner.hidden = false; this.bannerT = dur; this.banner.className = 'banner ' + kind; this.banner.style.setProperty('--k', color); this.banner.style.setProperty('--i', inkOn(color)); this.banner.replaceChildren(h('div.br1', { style: `clip-path:${torn(211, 'tb', .8, 3.5)}` }), h('div.br2', { style: `clip-path:${torn(212, 'tb', .9, 3.5)}` }, h('div.dots')), h('div.bw', null, h('b.big', null, word), sub ? h('span', null, sub) : null));
    if (!profile.settings.reducedMotion) this.banner.animate([{ transform: 'translateX(-60%) rotate(-4deg)', opacity: 0 }, { transform: 'translateX(1.5%) rotate(-1.5deg)', opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }
  private bump(e: HTMLElement | undefined) { if (e && !profile.settings.reducedMotion) e.animate([{ transform: 'scale(1.8) rotate(-8deg)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); }
  onEvent(e: SimEvent, s: MatchState, c: MatchConfig, slots: readonly number[]) {
    if (!this.cfg) return; this.lessons?.onEvent(e, s, slots); const mine = e.p >= 0 && s.controls.some(q => q.body === e.p && slots.includes(q.slot)), nm = e.p >= 0 ? first(c.lineup[e.p]?.name ?? '') : '';
    switch (e.k) {
      case 'goal': { const t = (e.id === 1 ? 1 : 0) as Team, own = e.p >= 0 && teamOf(e.p) !== t; this.bump(this.scoreEl[t]); this.shout(own ? 'Own goal' : 'Goal', own ? `${nm} would like that back` : `${nm}${e.q >= 0 ? `, from ${first(c.lineup[e.q].name)}` : ''}. ${['Dave saw it late.', 'Dave blames the sun.', 'Dave is fine.', 'Not a word from Dave.', 'Dave got a hand to nothing.'][(s.score[0] * 3 + s.score[1]) % 5]}`, c.teams[t].kit.primary, 2.3); break; }
      case 'nutmeg': this.pop(c.mode === 'panna' ? 'Panna +1' : 'Through the legs', e.p, s, 'hot', 1.2); if (c.mode === 'panna') this.bump(this.scoreEl[teamOf(e.p)]); break;
      case 'skill': if (mine && e.v < 1 && SKILLS[e.id]) this.pop(SKILLS[e.id].name, e.p, s); else if (mine && e.q >= 0) this.pop('Sold him', e.p, s, 'cool'); break;
      case 'combo': if (mine && e.v >= 3) this.pop(`x${e.v}`, e.p, s, 'x'); break;
      case 'wallpass': if (mine) this.pop('Off the wall', e.p, s, 'cool'); break;
      case 'tackle': if (mine) this.pop(e.v >= 1 ? 'Clean slide' : 'Yoink', e.p, s, 'cool'); break;
      case 'pickup': if (mine && POWERUPS[e.id]) this.pop(POWERUPS[e.id].name, e.p, s, 'pw'); break;
      case 'tea': this.shout('Tea break', `${c.lineup[e.p]?.name ?? 'Dave'} has gone for a cuppa. Shoot.`, '#c79bff', 1.5, 'small'); break;
      case 'superReady': { const t = (e.id === 1 ? 1 : 0) as Team; this.bump(this.heatEl[t]); break; }
      case 'super': { const d = SUPERS[e.id]; this.shout('Full send', d ? d.name : nm, d?.color ?? '#ff4b1f', 1.05, 'small'); break; }
      case 'over': this.shout('Full time', '', '#ece1ca', 1.6); break;
    }
  }
  chat(body: number, phrase: number) { const q = this.chats.find(x => x.body === body) ?? this.chats.reduce((a, b) => (a.t < b.t ? a : b)); if (!q) return; q.body = body; q.t = 2.4; q.m.el.replaceChildren(h('b', null, QUICK_CHAT[phrase] ?? '')); }
}
