// On-screen controls: a stick that appears under the left thumb, labelled buttons on the right, swipes for skills.
import type { ReadContext } from './types.ts';

const el = (cls: string, parent: Element, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.append(d); return d; };
const R = 56;                    // stick travel in CSS px at scale 1
const SWIPE = 34, SWIPE_MS = 320;
type Btn = 'pass' | 'shoot' | 'lob' | 'super' | 'switch' | 'power' | 'close';
const BTNS: Btn[] = ['pass', 'shoot', 'lob', 'super', 'switch', 'power', 'close'];

export class TouchPad {
  readonly root: HTMLElement;
  mx = 0; my = 0; sprint = false;
  readonly held = new Set<string>(); readonly tapped = new Set<string>();
  flick: { x: number; y: number } | null = null;
  onStart: () => void = () => {}; onUse: () => void = () => {};
  private btn = {} as Record<Btn, HTMLElement>; private label = {} as Record<Btn, HTMLElement>;
  private nub: HTMLElement; private ring: HTMLElement;
  private stickId = -1; private ox = 0; private oy = 0; private scale = 1;
  private swipes = new Map<number, { x: number; y: number; t: number }>();
  private byPointer = new Map<number, Btn>();
  private shown = ''; visible = false;

  constructor() {
    this.root = document.createElement('div'); this.root.id = 'touch'; this.root.hidden = true;
    const left = el('t-left', this.root), right = el('t-right', this.root);
    this.ring = el('t-ring', left); this.nub = el('t-nub', this.ring);
    for (const b of BTNS) { this.btn[b] = el('t-btn t-' + b, right); this.label[b] = el('t-lab', this.btn[b]); }
    const pause = document.createElement('button'); pause.className = 't-pause'; pause.setAttribute('aria-label', 'Pause'); pause.innerHTML = '<i></i><i></i>'; this.root.append(pause);
    pause.addEventListener('click', () => { this.onUse(); this.onStart(); });
    this.root.addEventListener('contextmenu', e => e.preventDefault());
    this.context({ hasBall: false, defending: false, scope: 'team', superReady: false, held: false } as ReadContext); // the first real reading comes after the walk-on; blank buttons until then look broken

    left.addEventListener('pointerdown', e => {
      if (this.stickId >= 0) return; this.onUse(); this.stickId = e.pointerId; left.setPointerCapture(e.pointerId);
      const r = left.getBoundingClientRect(), pad = R * this.scale + 10; // keep the whole ring on screen
      this.ox = Math.min(Math.max(e.clientX, r.left + pad), r.right - pad); this.oy = Math.min(Math.max(e.clientY, r.top + pad), r.bottom - pad);
      this.ring.style.transform = `translate(${this.ox - r.left}px,${this.oy - r.top}px)`; this.ring.classList.add('on'); this.moveStick(e);
    });
    left.addEventListener('pointermove', e => { if (e.pointerId === this.stickId) this.moveStick(e); });
    const endL = (e: PointerEvent) => { if (e.pointerId === this.stickId) this.dropStick(); };
    left.addEventListener('pointerup', endL); left.addEventListener('pointercancel', endL); left.addEventListener('lostpointercapture', endL);

    right.addEventListener('pointerdown', e => {
      this.onUse(); right.setPointerCapture(e.pointerId);
      const hit = this.hit(e.clientX, e.clientY);
      if (hit) { this.byPointer.set(e.pointerId, hit); this.press(hit, true); } else this.swipes.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    });
    right.addEventListener('pointermove', e => {
      const s = this.swipes.get(e.pointerId); if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y, d = Math.hypot(dx, dy);
      if (e.timeStamp - s.t > SWIPE_MS) { s.x = e.clientX; s.y = e.clientY; s.t = e.timeStamp; return; } // slow drag: start again from here
      if (d > SWIPE) { this.flick = { x: dx / d, y: dy / d }; this.swipes.delete(e.pointerId); }
    });
    const endR = (e: PointerEvent) => {
      this.swipes.delete(e.pointerId); const b = this.byPointer.get(e.pointerId);
      if (b) { this.byPointer.delete(e.pointerId); if (![...this.byPointer.values()].includes(b)) this.press(b, false); }
    };
    right.addEventListener('pointerup', endR); right.addEventListener('pointercancel', endR);
  }
  private hit(x: number, y: number): Btn | null { // nearest visible button, with some forgiveness for thumbs
    let best: Btn | null = null, bd = 1e9;
    for (const b of BTNS) {
      if (this.btn[b].hidden) continue; const r = this.btn[b].getBoundingClientRect(); if (!r.width) continue;
      const d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) - r.width / 2; if (d < 12 && d < bd) { bd = d; best = b; }
    }
    return best;
  }
  private press(b: Btn, on: boolean) { this.btn[b].classList.toggle('on', on); if (on) { this.held.add(b); this.tapped.add(b); } else this.held.delete(b); }
  private moveStick(e: PointerEvent) {
    const r = R * this.scale; let dx = (e.clientX - this.ox) / r, dy = (e.clientY - this.oy) / r; const m = Math.hypot(dx, dy);
    this.sprint = m > 1.3; if (m > 1) { dx /= m; dy /= m; }
    this.nub.style.transform = `translate(${dx * r}px,${dy * r}px)`; this.ring.classList.toggle('sprint', this.sprint);
    this.mx = dx; this.my = dy;
  }
  private dropStick() { this.stickId = -1; this.mx = this.my = 0; this.sprint = false; this.ring.classList.remove('on', 'sprint'); this.nub.style.transform = ''; }
  release() { this.dropStick(); this.held.clear(); this.tapped.clear(); this.byPointer.clear(); this.swipes.clear(); this.flick = null; for (const b of BTNS) this.btn[b].classList.remove('on'); }
  show(v: boolean, scale: number, leftHanded: boolean) {
    this.scale = scale; this.root.style.setProperty('--ts', String(scale)); this.root.classList.toggle('flip', leftHanded);
    if (v === this.visible) return; this.visible = v; this.root.hidden = !v; if (!v) this.release();
  }
  context(c: ReadContext) {
    const atk = c.hasBall || c.defending === false; const k = `${+c.hasBall}${+atk}${c.scope}${+c.superReady}${+!!c.held}`; if (k === this.shown) return; this.shown = k;
    const t: Record<Btn, string> = { pass: atk ? 'PASS' : 'SHOVE', shoot: atk ? 'SHOOT' : 'TACKLE', lob: atk ? 'LOB' : 'SLIDE', super: 'FULL<br>SEND', switch: c.scope === 'team' ? 'SWITCH' : 'CALL', power: 'USE', close: c.hasBall ? 'CLOSE' : 'JOCKEY' };
    for (const b of BTNS) this.label[b].innerHTML = t[b];
    this.root.classList.toggle('def', !atk);
    this.hide('super', !c.superReady); this.hide('power', !c.held); this.hide('switch', c.scope === 'player' && c.hasBall);
  }
  private hide(b: Btn, h: boolean) { this.btn[b].hidden = h; if (h && this.held.has(b)) this.press(b, false); }
}
