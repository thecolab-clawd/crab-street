// Small DOM kit: element builder, focusable widgets and the pieces every poster is made of.
import type { GlyphName } from '../input/types.ts';
import type { Appearance, Kit } from '../../shared/types.ts';
import { torn } from './art.ts';

type Child = Node | string | number | null | undefined | false | Child[];
export function h(sel: string, props?: Record<string, any> | null, ...kids: Child[]): HTMLElement {
  const [tag, ...cls] = sel.split('.'); const e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props) for (const k in props) { const v = props[k]; if (v === undefined || v === null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : String(v)); }
  const put = (c: Child) => { if (Array.isArray(c)) c.forEach(put); else if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c)); }; put(kids); return e;
}
/* ---------------- focus */
export interface Focus {
  k: string; ok?: () => void; lr?: (d: -1 | 1, repeat: boolean) => void; alt?: () => void; alt2?: () => void; onfocus?: () => void; off?: boolean;
}
export const FOCUS = new WeakMap<Element, Focus>();
export function foc(e: HTMLElement, f: Focus): HTMLElement {
  FOCUS.set(e, f); e.classList.add('f'); e.dataset.k = f.k; e.tabIndex = -1; if (!e.hasAttribute('role')) e.setAttribute('role', 'button'); if (f.off) { e.classList.add('off'); e.setAttribute('aria-disabled', 'true'); } return e;
}
/* ---------------- poster parts */
let seed = 0; export const reseed = (n = 1) => { seed = n; }; // same rips every time a screen redraws
export function sheet(sel: string, edges: string, props?: Record<string, any> | null, ...kids: Child[]): HTMLElement { // torn paper with its white fibre showing
  const s = ++seed; const { style = '', ...rest } = props ?? {};
  return h('div.sheet' + (sel ? '.' + sel : ''), { ...rest, style }, h('div.rip', { style: `clip-path:${torn(s, edges, .75)}` }), h('div.skin', { style: `clip-path:${torn(s + 50, edges, 1.05)}` }), h('div.in', null, ...kids));
}
export const tape = (style: string, text = '') => h('div.tape', { style }, text);
export const big = (text: string, cls = '') => h('div.big' + (cls ? '.' + cls : ''), { 'data-t': text }, text);
export const scrawl = (text: string, style = '') => h('div.scrawl', { style }, text);
export const g = (name: GlyphName, dev?: string) => h('span.g', { 'data-g': name, 'data-gd': dev });
export const html = (s: string, cls = '') => h('span' + (cls ? '.' + cls : ''), { html: s });

/* ---------------- widgets */
export interface Opt<T> { id: T; name: string; note?: string; off?: boolean; }
export function option<T>(k: string, label: string, opts: readonly Opt<T>[], cur: T, set: (v: T) => void, note?: string): HTMLElement {
  const at = Math.max(0, opts.findIndex(o => o.id === cur)); const go = (d: number) => { for (let i = 1; i <= opts.length; i++) { const o = opts[(at + d * i + opts.length * i) % opts.length]; if (!o.off) return set(o.id); } };
  const e = h('div.opt', { role: 'spinbutton', 'aria-label': label, 'aria-valuetext': opts[at]?.name }, h('div.ol', null, label), h('div.ov', null, h('i.ar.l', { onclick: (x: Event) => { x.stopPropagation(); go(-1); } }), h('b', null, opts[at]?.name ?? ''), h('i.ar.r')), note ?? opts[at]?.note ? h('div.on', null, note ?? opts[at]?.note) : null);
  return foc(e, { k, ok: () => go(1), lr: d => go(d) });
}
export const toggle = (k: string, label: string, v: boolean, set: (v: boolean) => void, note?: string) => option(k, label, [{ id: true, name: 'On' }, { id: false, name: 'Off' }], v, set, note);
/** Redraws itself, so dragging survives. */
export function slider(k: string, label: string, v: number, lo: number, hi: number, step: number, set: (v: number) => void, show = (x: number) => Math.round(x * 100) + '%'): HTMLElement {
  const bar = h('div.bar', null, h('i')), out = h('b', null, show(v)); const e = h('div.opt.sl', { role: 'slider', 'aria-label': label }, h('div.ol', null, label), h('div.ov', null, bar, out));
  const draw = () => { bar.style.setProperty('--v', String((v - lo) / (hi - lo))); out.textContent = show(v); }, put = (x: number) => { x = Math.round(Math.min(hi, Math.max(lo, x)) / step) * step; if (Math.abs(x - v) > 1e-6) { v = x; draw(); set(v); } }; draw();
  const drag = (ev: PointerEvent) => { const r = bar.getBoundingClientRect(); put(lo + (ev.clientX - r.left) / r.width * (hi - lo)); };
  bar.addEventListener('pointerdown', ev => { bar.setPointerCapture(ev.pointerId); drag(ev); bar.onpointermove = drag; }); const end = () => { bar.onpointermove = null; }; bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  return foc(e, { k, lr: (d, rep) => put(v + d * step * (rep ? 2 : 1)) });
}
export const button = (k: string, label: Child, ok: () => void, o: { cls?: string; off?: boolean; note?: string; onfocus?: () => void } = {}) => foc(h('div.btn' + (o.cls ? '.' + o.cls : ''), null, h('b', null, label), o.note ? h('small', null, o.note) : null), { k, ok, off: o.off, onfocus: o.onfocus });
export const statBars = (s: Record<string, number>) => h('div.stats', null, Object.entries(s).map(([k, v]) => h('div.st', null, h('span', null, k), h('i', { style: `--v:${v / 100}` }), h('b', null, String(Math.round(v))))));

/* ---------------- 3D figures: a gap in the layout that the runtime fills */
export interface FigSpec { key: string; look: Appearance; kit: Kit | null; pose?: string; yaw?: number; bust?: boolean; dim?: boolean; z?: number; }
export const FIGS = new WeakMap<Element, FigSpec>();
export function fig(spec: FigSpec, cls = '', style = ''): HTMLElement { const e = h('div.fig' + (cls ? '.' + cls : ''), { style }); FIGS.set(e, spec); return e; }
