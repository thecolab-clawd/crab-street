// Faces on the screen: torn-paper bubbles, the on-air sign, and where each face currently lives. Reads Facecam's state, never changes it (except "all off").
import { h } from '../ui/kit.ts';
import { torn } from '../ui/art.ts';
import type { Facecam, FacecamState, PeerView } from './index.ts';
import type { Person } from './consent.ts';
import { addStyles } from './css.ts';
import { MOUSTACHE } from './dave.ts';

export type Spot = 'goal' | 'results';
const GOAL_MS = 2800;
interface Bubble { el: HTMLElement; face: HTMLElement; video: HTMLVideoElement; letter: HTMLElement; note: HTMLElement; name: HTMLElement; mute: HTMLElement; tash: HTMLElement; own: MediaStream | null; slot: number; pic: boolean; lv: number; }

export class FacecamView {
  private layer = h('div', { id: 'facecam' }); private left = h('div.fc-tray.l'); private right = h('div.fc-tray.r'); private spotEl = h('div.fc-spot'); private sound = h('div', { hidden: true });
  private airText = h('span'); private airSign = h('span.fc-on'); private air = h('div.fc-air', { role: 'status', hidden: true }, this.airSign, this.airText);
  private faces = new Map<number, Bubble>(); private ears = new Map<number, HTMLAudioElement>(); private docks = new Map<number, HTMLElement>(); private group: HTMLElement | null = null; private lent: Map<number, HTMLElement> | null = null;
  private spot: { slot: number; mode: Spot } | null = null; private spotTimer = 0; private vol = 1; private soon = false; private gone = false; private unstyle = addStyles(); private waiting = false;
  /** Everyone's faces as gig posters. */ poster = false;
  /** A moustache for all. */ dave = false;
  constructor(private fc: Facecam) {
    const off = h('button.fc-off', { type: 'button', tabindex: -1, 'aria-label': 'Facecam: everything off', onclick: (e: Event) => { e.stopPropagation(); fc.allOff(); } }, 'All off'); this.air.append(off);
    this.layer.append(this.left, this.right, this.spotEl, this.air, this.sound); document.body.append(this.layer);
  }
  /* ---------------------------------------------- where faces go: spotlight, then the facecam screen, then dock, then attach, then the corner */
  attach(el: HTMLElement | null) { this.group = el; el?.classList.add('fc-row'); this.later(); }
  dock(slot: number, el: HTMLElement | null) { if (el) this.docks.set(slot, el); else this.docks.delete(slot); this.later(); }
  /** For the facecam screen: overrides docks while it is open. */
  borrow(m: Map<number, HTMLElement> | null) { this.lent = m; this.later(); }
  /** The facecam screen is up, so there is no need to announce what it already shows. */
  get open() { return !!this.lent; }
  spotlight(slot: number, mode: Spot | null): boolean {
    clearTimeout(this.spotTimer); const b = [...this.faces.values()].find(f => f.slot === slot); this.spot = mode && b?.pic ? { slot, mode } : null; if (this.spot) this.spotEl.dataset.mode = mode!;
    if (this.spot && mode === 'goal') this.spotTimer = window.setTimeout(() => { this.spot = null; this.place(); }, GOAL_MS); this.place(); return !!this.spot;
  }
  setVisible(on: boolean) { this.layer.classList.toggle('fc-hush', !on); }
  setPoster(on: boolean) { this.poster = on; this.sync(); }
  setDave(on: boolean) { this.dave = on; this.sync(); }
  /** Voices only, 0..1. */
  setVolume(v: number) { this.vol = Math.min(1, Math.max(0, v)); for (const a of this.ears.values()) a.volume = this.vol; }
  /** Screens hand over containers before they put them on the page, so wait until they have. */
  private later() { if (this.soon) return; this.soon = true; queueMicrotask(() => { this.soon = false; if (!this.gone) this.place(); }); }
  private home(b: Bubble, team: number): HTMLElement { const on = (e: HTMLElement | null | undefined) => (e?.isConnected ? e : null); return (this.spot?.slot === b.slot ? this.spotEl : null) ?? on(this.lent?.get(b.slot)) ?? on(this.docks.get(b.slot)) ?? on(this.group) ?? (team ? this.right : this.left); }
  private place() { for (const [id, b] of this.faces) { const p = this.who(id), to = this.home(b, p?.team ?? 0); if (b.el.parentElement !== to) { to.append(b.el); this.play(b.video); } } } // moving a video pauses it
  private who(id: number): Person | undefined { return id ? this.fc.state.peers.find(p => p.id === id) : this.fc.me; }

  /* ---------------------------------------------- content */
  sync() {
    if (this.gone) return; const s = this.fc.state, keep = new Set<number>();
    if (s.cam || (s.mic && s.room)) { keep.add(0); this.draw(0, this.fc.me, s.cam, s.cam ? '' : 'On the mic', false, s); }
    for (const p of s.peers) {
      if (!p.mutual || !(p.cam || p.mic)) continue; keep.add(p.id); const pic = p.cam && p.seeing && !p.hidden && p.link !== 'failed'; this.draw(p.id, p, pic, pic ? '' : this.excuse(p), p.muted, s);
    }
    for (const [id, b] of this.faces) if (!keep.has(id)) { b.video.srcObject = null; b.el.remove(); this.faces.delete(id); }
    this.listen(s); this.place(); this.air.hidden = !(s.cam || s.mic); if (!this.air.hidden) this.airSign.textContent = s.room ? 'On air' : 'Camera on'; if (!this.air.hidden) this.airText.textContent = !s.room ? 'Only you' : `${s.cam ? 'Cam' : ''}${s.cam && s.mic ? ' + ' : ''}${s.mic ? 'mic' : ''}, ${s.onAir ? `${s.onAir} watching`.replace('watching', s.cam ? 'watching' : 'listening') : 'nobody yet'}`;
  }
  private excuse(p: PeerView) { return p.link === 'failed' ? 'No connection' : p.link === 'none' || p.link === 'connecting' ? 'Connecting' : p.hidden ? 'Hidden' : p.cam ? 'Bad line' : 'On the mic'; }
  private make(id: number, p: Person): Bubble {
    const video = h('video', { playsinline: true, autoplay: true, muted: true, disablepictureinpicture: true }) as HTMLVideoElement; video.muted = true;
    const letter = h('b'), note = h('span'), tash = h('div.fc-tash', { html: MOUSTACHE, hidden: true }), face = h('div.fc-face', null, h('div.fc-vid', null, video), h('div.fc-tint'), h('div.fc-none', null, letter, note), h('div.fc-dots'), tash), name = h('div.fc-name'), mute = h('div.fc-mute', { hidden: true }, 'Muted');
    const el = h('div.fc-b' + (id ? '' : '.me'), null, h('div.fc-ring', { style: `clip-path:${torn(id * 7 + 31, 'trbl', .3, 7)}` }), h('div.fc-paper', { style: `clip-path:${torn(id * 7 + 5, 'trbl', .32, 5)}` }), face, name, mute);
    const b: Bubble = { el, face, video, letter, note, name, mute, tash, own: null, slot: p.slot, pic: false, lv: 0 }; this.faces.set(id, b); return b;
  }
  private draw(id: number, p: Person, pic: boolean, why: string, muted: boolean, s: FacecamState) {
    const b = this.faces.get(id) ?? this.make(id, p); b.slot = p.slot; b.el.style.setProperty('--c', p.color); const n = id ? p.name : 'You'; if (b.name.textContent !== n) b.name.textContent = n; b.letter.textContent = [...n][0] ?? '?'; b.note.textContent = why; b.mute.hidden = !muted;
    const src = this.fc.streams(id); let want = src.video; if (!id) { if (src.track && b.own?.getVideoTracks()[0] !== src.track) b.own = new MediaStream([src.track]); want = src.track ? b.own : null; }
    if (!pic) want = null; // hidden faces are not even decoded to the page
    if (b.video.srcObject !== want) { b.video.srcObject = want; if (want) this.play(b.video); } if (b.pic !== pic) { b.pic = pic; b.el.classList.toggle('pic', pic); }
    b.el.classList.toggle('print', this.poster && !s.videoLevel);
    b.tash.hidden = !this.dave;
  }
  private play(v: HTMLMediaElement) { if (v.srcObject) void v.play().catch(() => {}); }
  private listen(s: FacecamState) {
    const keep = new Set<number>();
    for (const p of s.peers) {
      const src = p.mutual ? this.fc.streams(p.id).audio : null; if (!src) continue; keep.add(p.id); let a = this.ears.get(p.id); if (!a) { a = h('audio', { autoplay: true }) as HTMLAudioElement; a.volume = this.vol; this.sound.append(a); this.ears.set(p.id, a); }
      a.muted = p.muted; if (a.srcObject !== src) a.srcObject = src; if (a.paused && src.getTracks().length) a.play().catch((e: Error) => { if (e?.name === 'NotAllowedError') this.unlock(); });
    }
    for (const [id, a] of this.ears) if (!keep.has(id)) { a.srcObject = null; a.remove(); this.ears.delete(id); }
  }
  /** The browser wants a press before it plays sound: the next one will do. */
  private unlock() { if (this.waiting) return; this.waiting = true; const f = () => { removeEventListener('pointerdown', f, true); removeEventListener('keydown', f, true); this.waiting = false; this.resume(); }; addEventListener('pointerdown', f, true); addEventListener('keydown', f, true); }
  resume() { if (this.gone) return; for (const b of this.faces.values()) if (b.video.paused) this.play(b.video); for (const a of this.ears.values()) if (a.paused) this.play(a); }
  /** Speaking rings, eight times a second. */
  levels(of: (id: number) => number) {
    let lost = false; for (const [id, b] of this.faces) { const v = of(id), lv = v > .12 ? 3 : v > .045 ? 2 : v > .012 ? 1 : 0; if (lv !== b.lv) { b.lv = lv; b.el.dataset.lv = String(lv); } lost ||= !b.el.isConnected; }
    if (lost) this.place(); // a screen was thrown away with a face still in it
  }
  dispose() { this.gone = true; clearTimeout(this.spotTimer); for (const b of this.faces.values()) { b.video.srcObject = null; b.el.remove(); } this.faces.clear(); for (const a of this.ears.values()) a.srcObject = null; this.ears.clear(); this.layer.remove(); this.unstyle(); }
}
