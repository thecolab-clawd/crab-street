// Plays a rendered track bar by bar from the renderer's cache, and bends it to the match.
import type { Graph } from './graph.ts';
import type { FromCore, ToCore } from './render/protocol.ts';
import type { TrackId } from './tracklist.ts';
type TrackMsg = Extract<FromCore, { t: 'track' }>;
interface Live { src: AudioBufferSourceNode[]; end: number; }
/** One continuous run of bars. A jump or a new track starts another deck and fades this one. */
class Deck { out: GainNode[]; live: Live[] = []; bar: number; prev = -1; time: number; dead = false; marks: { t: number; bar: number }[] = []; constructor(g: Graph, buses: AudioNode[], start: number, at: number, fade: number) { this.bar = start; this.time = at; this.out = buses.map(b => { const n = g.ctx.createGain(); n.gain.setValueAtTime(0, 0); n.gain.setValueAtTime(0, at); n.gain.linearRampToValueAtTime(1, at + fade); n.connect(b); return n; }); } }
export class Music {
  private stems: { g: GainNode; f?: BiquadFilterNode }[]; private flat: GainNode; private deck: Deck | null = null; private old: Deck[] = []; private gen = 0; private info: TrackMsg | null = null; private playing: TrackMsg | null = null; private playGen = -1; private done = 0; private bufs = new Map<number, (AudioBuffer | null)[]>(); private asked = new Set<number>(); private hook: (AudioBuffer | null)[] | null = null; private sting: AudioBuffer | null = null; private isFlat = false; private playFlat = false;
  private I = 0.4; private boostUntil = 0; private applied = -1; private trim: GainNode; private wantId: TrackId | null = null; stats = { bytes: 0, ms: 0, complete: false, late: 0 }; private flatWant = false;
  constructor(private g: Graph, private send: (m: ToCore) => void) {
    const c = g.ctx; this.trim = c.createGain(); this.trim.connect(g.music); this.stems = [0, 1, 2].map(i => { const n = c.createGain(); if (i === 0) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.4; n.connect(f).connect(this.trim); return { g: n, f }; } n.connect(this.trim); return { g: n }; }); this.flat = c.createGain(); this.flat.connect(g.music);
  }
  get id() { return this.wantId; }
  /** `flat` = whole mix in one pair of channels, for menus: less memory, nothing to adapt. */
  play(id: TrackId, flat: boolean) { if (this.wantId === id && this.flatWant === flat) return; this.wantId = id; this.flatWant = flat; this.gen++; this.info = null; this.done = 0; this.bufs.clear(); this.asked.clear(); this.hook = null; this.sting = null; this.isFlat = flat; this.stats.complete = false; this.send({ t: 'track', gen: this.gen, id, flat }); }
  stop(fade = 0.8) { this.wantId = null; this.gen++; this.info = null; this.playGen = -1; if (this.deck) this.retire(this.deck, this.g.ctx.currentTime, fade); this.deck = null; this.bufs.clear(); this.asked.clear(); this.hook = null; this.sting = null; }
  private retire(d: Deck, at: number, fade: number) { d.dead = true; for (const o of d.out) { o.gain.cancelScheduledValues(at); o.gain.setValueAtTime(1, at); o.gain.linearRampToValueAtTime(0, at + fade); } for (const l of d.live) for (const s of l.src) try { s.stop(at + fade + 0.02); } catch { /* never started */ } d.time = at + fade + 0.05; this.old.push(d); }
  recv(m: FromCore) {
    if (!('gen' in m) || m.gen !== this.gen) return;
    if (m.t === 'track') { this.info = m; this.ask(0, -1); this.ask(1, 0); } else if (m.t === 'progress') { this.done = m.done; this.stats = { ...this.stats, bytes: m.bytes, ms: m.ms, complete: m.complete }; if (this.info && !this.isFlat && !this.hook && m.done > this.info.hookBar) this.ask(this.info.hookBar, this.info.hookBar - 1); }
    else if (m.t === 'sting') this.sting = this.buf(m.ch, m.rate);
    else if (m.t === 'bar') { const c = m.ch, b = this.isFlat ? [c[0] && this.buf([c[0], c[1] ?? new Float32Array(c[0].length)], this.g.ctx.sampleRate)] : [[c[0]], [c[1], c[2]], [c[3], c[4]]].map(p => { const f = p.find(x => x); return f ? this.buf(p.map(x => x ?? new Float32Array(f.length)) as Float32Array[], this.g.ctx.sampleRate) : null; }); this.asked.delete(m.bar); this.bufs.set(m.bar, b as (AudioBuffer | null)[]); if (m.bar === this.info?.hookBar && !this.isFlat) this.hook = b as (AudioBuffer | null)[]; }
    this.tick();
  }
  private buf(ch: Float32Array[], rate: number) { const b = this.g.ctx.createBuffer(ch.length, ch[0].length, rate); ch.forEach((x, i) => b.copyToChannel(x as Float32Array<ArrayBuffer>, i)); return b; }
  private ask(bar: number, prev: number) { if (this.bufs.has(bar) || this.asked.has(bar)) return; this.asked.add(bar); this.send({ t: 'bar', gen: this.gen, bar, prev }); }
  private follow(bar: number, i: TrackMsg) { return bar >= i.bars ? i.loopBar + 1 : bar + 1; } // bar number `bars` is the loop's first bar with the ending ringing through it
  /** Called often. Keeps at least two bars scheduled so a busy main thread cannot starve the music. */
  tick() {
    const t = this.g.ctx.currentTime, i = this.info; this.old = this.old.filter(d => { if (d.time > t) return true; d.out.forEach(o => o.disconnect()); return false; });
    if (i && this.playGen !== this.gen && this.bufs.has(0) && this.bufs.has(1) && this.done >= Math.min(4, i.bars)) { const at = this.deck ? this.grid(4, 0.04) : t + 0.06; if (this.deck) this.retire(this.deck, at, 0.25); this.deck = new Deck(this.g, this.isFlat ? [this.flat] : this.stems.map(s => s.g), 0, at, 0.005); this.playing = i; this.playGen = this.gen; this.playFlat = this.isFlat; this.trim.gain.setValueAtTime(0.62, at); this.flat.gain.setValueAtTime(0.85, at); this.applied = -1; }
    const d = this.deck; if (d && i && this.playGen === this.gen) {
      while (d.live.length && d.live[0].end < t) d.live.shift(); const len = i.barLen / this.g.ctx.sampleRate;
      while (d.time < t + Math.max(2.6, len * 1.6)) { const b = this.bufs.get(d.bar) ?? (d.bar === i.hookBar ? this.hook : undefined); if (!b) break; if (d.time < t + 0.01) { this.stats.late++; d.time = t + 0.05; } const src: AudioBufferSourceNode[] = []; b.forEach((x, k) => { if (!x) return; const s = this.g.ctx.createBufferSource(); s.buffer = x; s.connect(d.out[k]); s.start(d.time); src.push(s); }); d.live.push({ src, end: d.time + len }); d.marks.push({ t: d.time, bar: d.bar }); if (d.marks.length > 6) d.marks.shift(); d.time += len; this.bufs.delete(d.bar); d.prev = d.bar; d.bar = this.follow(d.bar, i); }
      let p = d.prev, b = d.bar; for (let k = 0; k < 2; k++) { this.ask(b, p); p = b; b = this.follow(b, i); }
    }
    const I = t < this.boostUntil ? 1 : this.I; if (Math.abs(I - this.applied) > 0.03) this.shape(I);
  }
  private shape(I: number) {
    const up = I > this.applied, at = up && this.applied >= 0 ? this.grid(1, 0) : this.g.ctx.currentTime, tau = up ? 0.12 : 0.9; this.applied = I; const s = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, set = (p: AudioParam, v: number) => { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, tau); };
    set(this.stems[0].g.gain, 0.7 + 0.3 * s(I / 0.5)); set(this.stems[0].f!.frequency, 380 * Math.pow(52, s(I / 0.4))); set(this.stems[1].g.gain, 0.8 + 0.2 * s(I / 0.6)); set(this.stems[2].g.gain, s((I - 0.3) / 0.4));
  }
  set intensity(v: number) { this.I = Math.max(0, Math.min(1, v)); }
  get beatLen() { return this.playing ? this.playing.barLen / this.g.ctx.sampleRate / 4 : 0.5; }
  /** Next time that falls on a multiple of `beats` within the bar, at least `min` seconds away. */
  grid(beats: number, min = 0.015): number { const t = this.g.ctx.currentTime + min, d = this.deck; if (!d || !d.marks.length || !this.playing) return t; let m = d.marks[0]; for (const x of d.marks) if (x.t <= t) m = x; const u = beats * this.beatLen; return Math.max(t, m.t + Math.ceil((t - m.t) / u - 1e-6) * u); }
  /** Goal: on the next beat, cut to the hook with the sting over it. Returns when it lands. */
  goal(): number {
    const at = this.grid(1, 0.05), i = this.info, d = this.deck; this.boostUntil = at + 9; if (!d || !i || this.playFlat || this.playGen !== this.gen || !this.hook) return at;
    this.retire(d, at, 0.012); const n = new Deck(this.g, this.stems.map(s => s.g), i.hookBar, at, 0.003); n.prev = i.hookBar - 1; this.deck = n;
    if (this.sting) { const s = this.g.ctx.createBufferSource(), v = this.g.ctx.createGain(); s.buffer = this.sting; v.gain.value = 0.7; s.connect(v).connect(this.g.direct); s.start(at); for (const k of [0, 1, 2]) { const p = n.out[k].gain; p.cancelScheduledValues(at); p.setValueAtTime(0, at); p.linearRampToValueAtTime(k === 0 ? 0.55 : 0.3, at + 0.003); p.setTargetAtTime(1, at + Math.max(1.2, this.sting.duration * 0.45), 0.25); } } // the fanfare gets the room, then the band piles back in
    this.applied = -1; this.shape(1); this.tick(); return at;
  }
  get heldBytes() { let n = this.sting ? this.sting.length * this.sting.numberOfChannels * 4 : 0; const add = (b: (AudioBuffer | null)[]) => { for (const x of b) if (x) n += x.length * x.numberOfChannels * 4; }; this.bufs.forEach(add); if (this.hook) add(this.hook); this.deck?.live.forEach(l => add(l.src.map(s => s.buffer))); return n; }
}
