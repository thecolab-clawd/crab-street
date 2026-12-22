// Screen stack, focus and menu input. Screens are plain objects whose view() is rebuilt on refresh(); focus is kept by key.
import type { MenuEvent } from '../input/types.ts';
import type { AppApi, StageCharacter } from './api.ts';
import type { GlyphName } from '../input/types.ts';
import type { UiSound } from '../audio/index.ts';
import type { Appearance as FigLook, CourtId } from '../../shared/types.ts';
import { FIGS, FOCUS, foc, g, h, reseed } from './kit.ts';

export type Prompt = [GlyphName, string, (() => void)?];
export interface Screen {
  id: string; wall: 'orange' | 'teal' | 'paper' | 'ink' | 'court' | 'none';
  view(): HTMLElement;
  /** Behind the 3D. */
  back?(): HTMLElement | null;
  court?: () => { id: CourtId; time: 'default' | 'alt' } | null;
  prompts?(): Prompt[];
  focus0?: string;
  /** First look at every menu event. Return true to swallow it: shared menus route by device here. */
  onMenu?(e: MenuEvent): boolean;
  onBack?(): void; onTab?(d: -1 | 1): void;
  enter?(): void; leave?(): void; tick?(dt: number): void;
  seed?: number;
}
const BACKDROP: Record<Screen['wall'], string> = { orange: '#ff4b1f', teal: '#15a89f', paper: '#ece1ca', ink: '#171412', court: '#171412', none: '#171412' };

/** Patch one tree into the shape of another. Backdrops use this so halftone masks stay decoded and never flash solid. */
function morph(a: Element, b: Element): Element {
  if (a.tagName !== b.tagName || a.namespaceURI !== b.namespaceURI || a.tagName === 'svg') { if (a.outerHTML !== b.outerHTML) { a.replaceWith(b); return b; } return a; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name); for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  const f = FIGS.get(b); if (f) FIGS.set(a, f); if (!b.firstElementChild) { if (a.textContent !== b.textContent || a.firstElementChild) a.replaceChildren(...b.childNodes); return a; }
  const kids = [...b.children]; if (a.firstChild && !a.firstElementChild) a.replaceChildren(); while (a.children.length > kids.length) a.lastElementChild!.remove(); kids.forEach((k, i) => { const o = a.children[i]; if (o) morph(o, k); else a.append(k); }); return a;
}
export class Shell {
  stack: Screen[] = []; private memory = new Map<string, string>(); private root: HTMLElement; private backEl: HTMLElement; private cur: HTMLElement | null = null;
  focusKey = ''; private settle = 0; private lastShot = ''; private toasts: HTMLElement; private clock = 0;
  onStack: () => void = () => {};
  readonly app: AppApi;
  constructor(app: AppApi) {
    this.app = app; const need = (id: string) => document.getElementById(id) ?? document.body.appendChild(h('div', { id }));
    this.backEl = need('back'); this.root = need('ui'); this.toasts = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(this.toasts);
    let mx = -1, my = -1; // focus follows a mouse that moved, not one that a new screen appeared under
    this.root.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || (e.clientX === mx && e.clientY === my)) return; mx = e.clientX; my = e.clientY; const f = this.target(e); if (f && f.dataset.k !== this.focusKey) this.focus(f.dataset.k!, true); });
    this.root.addEventListener('click', e => { const f = this.target(e); if (!f) return; this.focus(f.dataset.k!, true); const s = FOCUS.get(f)!; if (s.off) return this.sfx('error'); if (s.ok) { this.sfx('select'); s.ok(); } });
    addEventListener('resize', () => { this.settle = .4; this.keepVisible(); });
    this.root.addEventListener('scroll', () => { this.settle = Math.max(this.settle, .1); }, true);
  }
  private target(e: Event) { const f = (e.target as Element).closest?.('.f') as HTMLElement | null; return f && this.cur?.contains(f) ? f : null; }
  get top(): Screen | undefined { return this.stack[this.stack.length - 1]; }
  sfx(n: UiSound) { this.app.audio.ui(n); }

  /* ---------------- stack */
  push(s: Screen) { this.remember(); this.top?.leave?.(); this.stack.push(s); this.show(true); }
  replace(s: Screen) { this.remember(); this.stack.pop()?.leave?.(); this.stack.push(s); this.show(true); }
  /** Whole new stack, e.g. back to the main menu with a sub-screen open. */
  reset(...s: Screen[]) { this.remember(); this.top?.leave?.(); this.stack = s; this.show(true); }
  pop() { if (this.stack.length < 2) return; this.remember(); this.stack.pop()!.leave?.(); this.show(true, true); }
  popTo(id: string) { const i = this.stack.findIndex(s => s.id === id); if (i < 0) return; this.remember(); this.top?.leave?.(); this.stack.length = i + 1; this.show(true, true); }
  clear() { this.remember(); this.top?.leave?.(); this.stack = []; this.cur?.remove(); this.cur = null; this.backEl.replaceChildren(); document.body.dataset.wall = 'none'; this.app.showCharacters(null); this.lastShot = ''; this.onStack(); }
  private remember() { if (this.top && this.focusKey) this.memory.set(this.top.id, this.focusKey); }
  private show(anim: boolean, backwards = false) {
    const s = this.top; if (!s) return; this.focusKey = this.memory.get(s.id) ?? s.focus0 ?? ''; s.enter?.(); if (this.top !== s) return; this.draw(anim, backwards); this.onStack();
  }
  redraw() { this.draw(false); this.onStack(); }
  refresh(key?: string) { if (key) this.focusKey = key; this.draw(false); }
  private draw(anim: boolean, backwards = false) {
    const s = this.top; if (!s) return; reseed(s.seed ?? [...s.id].reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, 7) & 1023);
    const scroll = new Map<string, number>(); this.cur?.querySelectorAll<HTMLElement>('[data-scroll]').forEach(e => scroll.set(e.dataset.scroll!, e.scrollTop));
    document.body.dataset.wall = s.wall; document.body.dataset.screen = s.id;
    const b = s.back?.() ?? null, old = this.backEl.firstElementChild; if (!b) this.backEl.replaceChildren(); else if (old && !anim) morph(old, b); else this.backEl.replaceChildren(b); if (anim) { this.backEl.classList.remove('enter'); void this.backEl.offsetWidth; this.backEl.classList.add('enter'); }
    const v = s.view(); v.classList.add('screen'); v.dataset.screen = s.id; if (anim) v.classList.add('enter', ...(backwards ? ['rev'] : []));
    const p = s.prompts?.() ?? [['ok', 'Choose'], ...(this.stack.length > 1 ? [['back', 'Back', () => this.goBack()] as Prompt] : [])] as Prompt[];
    if (p.length) v.append(h('div.foot', null, p.map(([gl, t, f]) => h('div.pr' + (f ? '.tap' : '') + (gl === 'start' && v.querySelector('[data-k=go],[data-k=save]') ? '.twin' : ''), { onclick: f ? (e: Event) => { e.stopPropagation(); this.sfx('select'); f(); } : null }, g(gl), h('span', null, t)))));
    this.cur?.remove(); this.cur = v; this.root.append(v); this.glyphs(v);
    if (anim) { let i = 0; v.querySelectorAll<HTMLElement>('.f,.pop').forEach(e => { if (i < 14) e.style.setProperty('--i', String(i++)); else e.style.setProperty('--i', '14'); }); }
    v.querySelectorAll<HTMLElement>('[data-scroll]').forEach(e => { e.scrollTop = scroll.get(e.dataset.scroll!) ?? 0; });
    this.focus(this.focusKey, true, true); const c = s.court?.() ?? null; this.app.showCourt(c?.id ?? null, c?.time); this.settle = anim ? .45 : .12; this.figures();
  }
  glyphs(root: ParentNode = document) { document.body.dataset.last = this.app.input.last().kind; root.querySelectorAll<HTMLElement>('[data-g]').forEach(e => { const x = this.app.input.glyph(e.dataset.g as GlyphName, e.dataset.gd); if ((e as any)._g !== x) { (e as any)._g = x; e.innerHTML = x; } }); }

  /* ---------------- focus */
  private all() { return this.cur ? [...this.cur.querySelectorAll<HTMLElement>('.f')].filter(e => e.offsetParent !== null) : []; }
  focus(key: string, quiet = false, first = false) {
    const all = this.all(); if (!all.length) { this.focusKey = ''; return; }
    const e = all.find(x => x.dataset.k === key) ?? (first ? all.find(x => x.dataset.k === this.top?.focus0) ?? all.find(x => !FOCUS.get(x)?.off && !x.dataset.k!.startsWith('tab-')) ?? all[0] : undefined); if (!e) return;
    const moved = this.focusKey !== e.dataset.k; this.focusKey = e.dataset.k!;
    all.forEach(x => x.classList.toggle('hot', x === e)); e.focus({ preventScroll: true }); this.keepVisible();
    if (!quiet && moved) this.sfx('move'); if (moved || first) FOCUS.get(e)?.onfocus?.();
  }
  /** Jump to the first thing below the tabs. */
  first() { if (this.focusKey.startsWith('tab-')) return; const e = this.all().find(x => !x.dataset.k!.startsWith('tab-')); if (e) this.focus(e.dataset.k!, true); }
  private keepVisible() { const e = this.cur?.querySelector<HTMLElement>('.f.hot'), box = e?.closest<HTMLElement>('[data-scroll]'); if (!e || !box) return; const a = e.getBoundingClientRect(), b = box.getBoundingClientRect(), m = Math.min(30, b.height * .12); if (a.top < b.top + m) box.scrollTop -= b.top + m - a.top; else if (a.bottom > b.bottom - m) box.scrollTop += a.bottom - b.bottom + m; }
  private move(d: 'up' | 'down' | 'left' | 'right', repeat: boolean) {
    const all = this.all(), from = all.find(e => e.dataset.k === this.focusKey); if (!from) return this.focus('', false, true);
    const A = from.getBoundingClientRect(), v = d === 'up' || d === 'down', sg = d === 'down' || d === 'right' ? 1 : -1; let best: HTMLElement | null = null, bs = 1e9, far: HTMLElement | null = null, fs = 1e9;
    for (const e of all) {
      if (e === from) continue; const B = e.getBoundingClientRect(); const ca = v ? A.top + A.height / 2 : A.left + A.width / 2, cb = v ? B.top + B.height / 2 : B.left + B.width / 2;
      const along = (cb - ca) * sg, gap = v ? Math.max(0, B.left - A.right, A.left - B.right) : Math.max(0, B.top - A.bottom, A.top - B.bottom), off = v ? Math.abs(B.left + B.width / 2 - A.left - A.width / 2) : Math.abs(B.top + B.height / 2 - A.top - A.height / 2);
      if (along > 4) { const edge = Math.max(0, v ? (sg > 0 ? B.top - A.bottom : A.top - B.bottom) : (sg > 0 ? B.left - A.right : A.left - B.right)), sc = edge + gap * 3 + off * .25 + along * .05; if (sc < bs) { bs = sc; best = e; } }
      else if (v && !repeat && along < -4 && gap < 4) { const sc = along; if (sc < fs) { fs = sc; far = e; } } // lists wrap, but not while a direction is held
    }
    const to = best ?? far; if (to) this.focus(to.dataset.k!); 
  }
  goBack() { const s = this.top; if (!s) return; this.sfx('back'); if (s.onBack) s.onBack(); else this.pop(); }
  handle(e: MenuEvent) {
    const s = this.top; if (!s) return; if (s.onMenu?.(e)) return;
    const el = this.cur?.querySelector<HTMLElement>('.f.hot'), f = el ? FOCUS.get(el) : undefined;
    switch (e.k) {
      case 'up': case 'down': return this.move(e.k, e.repeat);
      case 'left': case 'right': if (f?.lr) { this.sfx('move'); return f.lr(e.k === 'left' ? -1 : 1, e.repeat); } return this.move(e.k, e.repeat);
      case 'ok': if (!f) return; if (f.off) return this.sfx('error'); if (f.ok) { this.sfx('select'); f.ok(); } return;
      case 'back': return this.goBack();
      case 'alt': f?.alt?.(); return; case 'alt2': f?.alt2?.(); return;
      case 'tabL': case 'tabR': if (s.onTab) { this.sfx('tear'); s.onTab(e.k === 'tabL' ? -1 : 1); } return;
    }
  }
  /* ---------------- 3D figures */
  private figures() {
    if (!this.cur) return; const list: StageCharacter[] = [];
    for (const host of [this.backEl, this.cur]) host.querySelectorAll<HTMLElement>('.fig').forEach(e => { const f = FIGS.get(e); if (!f || !e.offsetParent) return; const r = e.getBoundingClientRect(); if (r.width < 4) return; list.push({ key: f.key, look: f.look, kit: f.kit, pose: f.pose ?? 'menu', region: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, frame: f.bust ? 'bust' : 'full', yaw: f.yaw ?? 0, dim: f.dim, z: f.z ?? 0 }); });
    const sig = JSON.stringify(list) + this.top?.wall; if (sig === this.lastShot) return; this.lastShot = sig;
    this.app.showCharacters(list.length ? { characters: list, backdrop: BACKDROP[this.top?.wall ?? 'paper'] } : null);
  }
  /** Turn or redress a figure without rebuilding the screen. */
  refigure(key: string, yaw: number, look?: FigLook) { this.cur?.querySelectorAll<HTMLElement>('.fig').forEach(e => { const f = FIGS.get(e); if (f?.key === key) { f.yaw = yaw; if (look) f.look = { ...look }; } }); this.figures(); }
  update(dt: number) {
    this.clock += dt; for (const e of [...this.app.input.menuEvents()]) if (this.stack.length) this.handle(e);
    this.top?.tick?.(dt); if (this.settle > 0) { this.settle -= dt; this.figures(); }
  }
  toast(msg: string, color = '#ff4b1f') { while (this.toasts.children.length > 2) this.toasts.firstChild!.remove(); const t = h('div.toast', { style: `--c:${color}` }, msg); this.toasts.append(t); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 2900); }
}
/** Tabs across the top of a screen; LB/RB move between them. */
export function tabs<T extends string>(shell: Shell, list: readonly { id: T; name: string }[], cur: T, set: (t: T) => void) {
  const go = (d: number) => { const i = list.findIndex(t => t.id === cur); set(list[(i + d + list.length) % list.length].id); };
  const el = h('div.tabs', { role: 'tablist' }, g('tabL'), list.map(t => foc(h('div.tab' + (t.id === cur ? '.cur' : ''), { role: 'tab', 'aria-selected': t.id === cur }, t.name), { k: 'tab-' + t.id, ok: () => set(t.id) })), g('tabR')); return { el, go };
}
