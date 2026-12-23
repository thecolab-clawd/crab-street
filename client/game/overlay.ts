// The runtime's own thin DOM layer, between the canvas and the interface: paper wipe, name plates, replay stamp.
// Every movement is set from the frame loop, never by CSS animation, so captured clips and real play match exactly.
import type { Kit } from '../../shared/types.ts';
import { clamp, rng, smooth } from './util.ts';

const torn = (seed: number) => { const r = rng(seed), a: string[] = [], N = 26; for (let i = 0; i <= N; i++) a.push(`${(3 + r() * 5).toFixed(1)}% ${(i / N * 100).toFixed(1)}%`); for (let i = N; i >= 0; i--) a.push(`${(92 + r() * 5).toFixed(1)}% ${(i / N * 100).toFixed(1)}%`); return `polygon(${a.join(',')})`; };
const css = `
#cs-film,#cs-wipe{position:fixed;inset:0;pointer-events:none;overflow:hidden;font-family:var(--disp,Impact,'Arial Narrow',sans-serif);contain:strict}
#cs-wipe .sheet{position:absolute;top:-6%;height:112%;width:150%;left:0;visibility:hidden;will-change:transform}
#cs-wipe .word{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:min(34vh,26vw);line-height:.8;letter-spacing:-.02em;text-transform:uppercase;white-space:nowrap;transform:rotate(-4deg)}
#cs-film .plate{position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;will-change:transform;text-align:center}
#cs-film .plate b{display:block;font-weight:400;font-size:clamp(16px,3.7vh,38px);line-height:1;padding:.12em .42em .16em;background:#f3ead6;color:#15120f;clip-path:polygon(1% 6%,99% 0,100% 92%,2% 100%);text-transform:uppercase}
#cs-film .plate i{display:inline-block;font-style:normal;font-size:clamp(11px,2vh,19px);line-height:1;padding:.25em .6em;margin-top:-.2em;text-transform:uppercase;letter-spacing:.04em}
#cs-film .rep{position:absolute;left:4vw;top:5vh;visibility:hidden;color:#f3ead6;font-size:clamp(22px,6vh,58px);line-height:1;text-transform:uppercase;transform:rotate(-3deg);text-shadow:.05em .05em 0 #e8432d}
#cs-film .rep small{display:block;font-size:.34em;letter-spacing:.05em;text-shadow:none;margin-top:.35em}
#cs-film .tag{position:absolute;left:50%;bottom:6.5vh;visibility:hidden;white-space:nowrap;display:flex;align-items:center;gap:.5em;padding:.16em .7em .2em;font-size:clamp(20px,7.4vh,76px);line-height:1;text-transform:uppercase;will-change:transform;clip-path:polygon(.6% 9%,24% 2%,61% 6%,99.4% 0,100% 90%,71% 97%,33% 93%,0 100%)}
#cs-film .tag b{font-weight:400}#cs-film .tag i{font-style:normal;font-size:.44em;line-height:1.08;letter-spacing:.02em}#cs-film .tag.side{left:5vw;transform-origin:0 100%}
#cs-film .wait{position:absolute;left:50%;bottom:16vh;transform:translateX(-50%);visibility:hidden;background:#f3ead6;color:#15120f;padding:.3em .7em;font-size:clamp(15px,3vh,30px);line-height:1;text-transform:uppercase}
#cs-film .hush{position:absolute;inset:0;visibility:hidden}
#cs-film .bar{position:absolute;left:0;right:0;height:9%;background:#0c0a09}`;
export interface Plate { name: string; sub: string; x: number; y: number; show: number; ink: string; }
export class Overlay {
  readonly el = document.createElement('div'); private top = document.createElement('div'); private sheet: HTMLDivElement[] = []; private word: HTMLDivElement; private plates: { el: HTMLDivElement; b: HTMLElement; i: HTMLElement; key: string; on: boolean }[] = []; private rep: HTMLDivElement; private tagEl = document.createElement('div'); private waitEl = document.createElement('div'); private tagT = -1; private tagD = 0; private tagKey = ''; private mid = false; private waitOn = false; private title = 'Again'; private bars: HTMLDivElement[] = []; private wipeT = -1; private wipeD = .62; private cut: (() => void) | null = null; private barK = -1; private repOn = false; private hint = '';
  constructor(reduced: () => boolean) {
    this.reduced = reduced; this.el.id = 'cs-film'; this.top.id = 'cs-wipe'; const st = new CSSStyleSheet(); st.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, st]; // our server's CSP forbids inline <style>
    for (let i = 0; i < 2; i++) { const b = document.createElement('div'); b.className = 'bar'; b.style[i ? 'bottom' : 'top'] = '0'; b.style.transform = `translateY(${i ? 101 : -101}%)`; this.bars.push(b); this.el.append(b); }
    this.rep = document.createElement('div'); this.rep.className = 'rep'; this.rep.innerHTML = 'Again<small></small>'; this.el.append(this.rep);
    this.tagEl.className = 'tag'; this.waitEl.className = 'wait'; this.waitEl.textContent = 'Waiting for the others'; this.el.append(this.tagEl, this.waitEl); this.hushEl.className = 'hush'; this.el.prepend(this.hushEl);
    for (let i = 0; i < 6; i++) { const e = document.createElement('div'); e.className = 'plate'; const b = document.createElement('b'), k = document.createElement('i'); e.append(b, k); this.el.append(e); this.plates.push({ el: e, b, i: k, key: '', on: false }); }
    for (let i = 0; i < 3; i++) { const s = document.createElement('div'); s.className = 'sheet'; s.style.clipPath = torn(i + 3); this.sheet.push(s); this.top.append(s); }
    this.word = document.createElement('div'); this.word.className = 'word'; this.sheet[2].append(this.word); 
    // Letterbox and plates go under the scoreboard; the wipe covers the scoreboard but never a menu.
    const hud = document.getElementById('hud'), ui = document.getElementById('ui'); document.body.insertBefore(this.el, hud); document.body.insertBefore(this.top, ui);
  }
  private reduced: () => boolean; private hushEl = document.createElement('div'); private hushK = 0;
  /** Lights down everywhere but round one point on the screen. 0 = up. */
  hush(k: number, x: number, y: number) {
    if (k < .01) { if (this.hushK) { this.hushK = 0; this.hushEl.style.visibility = 'hidden'; } return; } if (!this.hushK) this.hushEl.style.visibility = 'visible'; this.hushK = k;
    this.hushEl.style.background = `radial-gradient(circle at ${x.toFixed(0)}px ${y.toFixed(0)}px,rgba(9,6,14,0) 11vh,rgba(9,6,14,${(k * .55).toFixed(3)}) 24vh,rgba(9,6,14,${k.toFixed(3)}) 62vh)`;
  }
  /** Paper sweeps across; `cut` runs at the moment the screen is fully covered. */
  wipe(word: string, kit: Kit, cut: () => void, secs = .62) {
    if (this.wipeT >= 0) this.cut?.(); this.cut = cut; this.wipeT = 0; this.wipeD = secs;
    this.sheet[0].style.background = kit.secondary; this.sheet[1].style.background = '#15120f'; this.sheet[2].style.background = kit.primary; this.word.textContent = word; this.word.style.color = ink(kit.primary);
  }
  /** One small slip of paper in the lower fifth. Off to the side, because on film the middle has somebody's legs in it; `mid` for the match camera. Runs on real time and tears itself off after `secs`. */
  tag(word: string, sub: string, color: string, secs: number, mid = false) { this.mid = mid;
    this.tagEl.className = 'tag' + (mid ? '' : ' side'); this.tagEl.style.background = color; this.tagEl.style.color = ink(color); const b = document.createElement('b'), i = document.createElement('i'); b.textContent = word; i.textContent = sub; this.tagEl.replaceChildren(b, ...(sub ? [i] : [])); this.tagT = 0; this.tagD = secs; this.tagKey = word;
  }
  /** Take it down now, if it is still that one. */
  untag(word = '') { if (this.tagT >= 0 && (!word || word === this.tagKey)) this.tagD = Math.min(this.tagD, this.tagT + .12); }
  wait(on: boolean) { if (on !== this.waitOn) { this.waitOn = on; this.waitEl.style.visibility = on ? 'visible' : 'hidden'; } }
  private slip(dt: number) {
    if (this.tagT < 0) return; this.tagT += dt; const t = this.tagT, a = clamp(t / .13), z = clamp((this.tagD - t) / .12), k = 1 - (1 - a) * (1 - a), low = this.reduced(); if (t >= this.tagD) { this.tagT = -1; this.tagEl.style.visibility = 'hidden'; return; }
    this.tagEl.style.visibility = 'visible'; this.tagEl.style.opacity = String(Math.min(a * 2, z)); this.tagEl.style.transform = low ? `translateX(${this.mid ? -50 : 0}%)` : `translateX(calc(${this.mid ? -50 : 0}% + ${((1 - k) * -14 + (1 - z) * 6).toFixed(2)}vw)) rotate(${(-1.4 - (1 - k) * 4).toFixed(2)}deg)`;
  }
  get wiping() { return this.wipeT >= 0; }
  replay(on: boolean, hint: string, title = 'Again') { if (on && title !== this.title) { this.title = title; this.rep.firstChild!.textContent = title; } if (on !== this.repOn) { this.repOn = on; this.rep.style.visibility = on ? 'visible' : 'hidden'; } if (on && hint !== this.hint) { this.hint = hint; this.rep.lastElementChild!.innerHTML = hint; } }
  bar(k: number) { k = smooth(k); if (Math.abs(k - this.barK) < .002) return; this.barK = k; this.bars[0].style.transform = `translateY(${-101 * (1 - k)}%)`; this.bars[1].style.transform = `translateY(${101 * (1 - k)}%)`; }
  names(list: readonly Plate[]) {
    this.plates.forEach((p, n) => {
      const q = list[n], on = !!q && q.show > .01; if (on !== p.on) { p.on = on; p.el.style.visibility = on ? 'visible' : 'hidden'; } if (!on) return;
      if (p.key !== q.name + q.sub + q.ink) { p.key = q.name + q.sub + q.ink; p.b.textContent = q.name; p.i.textContent = q.sub; p.i.style.display = q.sub ? '' : 'none'; p.b.style.boxShadow = `inset 0 -.13em 0 ${q.ink}`; p.i.style.background = q.ink; p.i.style.color = ink(q.ink); }
      const s = smooth(q.show); p.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,0) rotate(${(n % 2 ? 1.6 : -2) + (1 - s) * 9}deg) scale(${(1.35 - .35 * s).toFixed(3)})`; p.el.style.opacity = String(clamp(s * 2));
    });
  }
  update(dt: number) {
    this.slip(dt);
    if (this.wipeT < 0) return; const was = this.wipeT; this.wipeT += dt / this.wipeD; const t = this.wipeT;
    if (was < .5 && t >= .5) { const c = this.cut; this.cut = null; c?.(); }
    if (t >= 1) { this.wipeT = -1; this.sheet.forEach(s => { s.style.visibility = 'hidden'; }); return; }
    if (this.reduced()) { this.sheet.forEach((s, i) => { s.style.visibility = i === 1 ? 'visible' : 'hidden'; s.style.transform = 'translateX(-15%)'; s.style.clipPath = 'none'; s.style.opacity = String(1 - Math.abs(t - .5) * 2); }); return; }
    this.sheet.forEach((s, i) => { const d = (2 - i) * .05, k = clamp((t - d * .9) / (1 - .1)), e = k < .5 ? 1 - Math.pow(1 - k * 2, 2.2) : 1 + Math.pow(k * 2 - 1, 2.2); s.style.visibility = 'visible'; s.style.transform = `translateX(${(-117 + e * 100).toFixed(2)}%)`; });
  }
  clear() { this.hush(0, 0, 0); this.names([]); this.wait(false); this.tagT = -1; this.tagEl.style.visibility = 'hidden'; this.replay(false, ''); this.bar(0); if (this.wipeT >= 0) { this.wipeT = -1; this.cut = null; this.sheet.forEach(s => { s.style.visibility = 'hidden'; }); } }
  dispose() { this.el.remove(); this.top.remove(); }
}
export function ink(bg: string) { const n = parseInt(bg.slice(1), 16) || 0, l = (n >> 16 & 255) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; return l > 140 ? '#15120f' : '#f3ead6'; }
