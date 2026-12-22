// Plays a rendered track bar by bar from the renderer's cache, and bends it to the match.
import type { Graph } from './graph.ts';
import type { FromCore, ToCore } from './render/protocol.ts';
import type { TrackId } from './tracklist.ts';
type TrackMsg = Extract<FromCore, { t: 'track' }>;
interface Live { src: AudioBufferSourceNode[]; end: number; }
/** One continuous run of bars. A jump or a new track starts another deck and fades this one. */
class Deck { out: GainNode[]; live: Live[] = []; bar: number; prev = -1; time: number; marks: { t: number; bar: number }[] = []; constructor(g: Graph, buses: AudioNode[], start: number, at: number, fade: number) { this.bar = start; this.time = at; this.out = buses.map(b => { const n = g.ctx.createGain(); n.gain.setValueAtTime(0, 0); n.gain.setValueAtTime(0, at); n.gain.linearRampToValueAtTime(1, at + fade); n.connect(b); return n; }); } }
interface Track { gen: number; id: TrackId; flat: boolean; info: TrackMsg | null; done: number; t0: number; bufs: Map<number, (AudioBuffer | null)[]>; asked: Set<number>; hook: (AudioBuffer | null)[] | null; sting: AudioBuffer | null; }
export class Music {
  private stems: { g: GainNode; f?: BiquadFilterNode }[]; private flat: GainNode; private trim: GainNode; private deck: Deck | null = null; private old: Deck[] = []; private gen = 0;
  /** What is sounding, and what is being rendered to replace it. The old track keeps playing until the new one is ready. */
  private cur: Track | null = null; private next: Track | null = null; private I = 0.4; private boostUntil = 0; private applied = -1; stats = { bytes: 0, ms: 0, complete: false, late: 0 };
  constructor(private g: Graph, private send: (m: ToCore) => void) {
    const c = g.ctx; this.trim = c.createGain(); this.trim.gain.value = 0.6; /* matches sit 3 dB under the menus so the ball can be heard */ this.trim.connect(g.music); this.stems = [0, 1, 2].map(i => { const n = c.createGain(); if (i === 0) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.4; n.connect(f).connect(this.trim); return { g: n, f }; } n.connect(this.trim); return { g: n }; }); this.flat = c.createGain(); this.flat.gain.value = 0.85; this.flat.connect(g.music);
  }
  get id() { return (this.next ?? this.cur)?.id ?? null; }
  /** `flat` = whole mix in one pair of channels, for menus: less memory, nothing to adapt. */
  play(id: TrackId, flat: boolean) { const w = this.next ?? this.cur; if (w && w.id === id && w.flat === flat) return; this.next = { gen: ++this.gen, id, flat, info: null, done: 0, t0: performance.now(), bufs: new Map(), asked: new Set(), hook: null, sting: null }; this.stats.complete = false; this.send({ t: 'track', gen: this.gen, id, flat }); }
  stop(fade = 0.8) { this.next = this.cur = null; if (this.deck) this.retire(this.deck, this.g.ctx.currentTime, fade); this.deck = null; }
  private retire(d: Deck, at: number, fade: number) { for (const o of d.out) { o.gain.cancelScheduledValues(at); o.gain.setValueAtTime(1, at); o.gain.linearRampToValueAtTime(0, at + fade); } for (const l of d.live) for (const s of l.src) try { s.stop(at + fade + 0.02); } catch { /* never started */ } d.time = at + fade + 0.05; this.old.push(d); }
  recv(m: FromCore) {
    if (!('gen' in m)) return; const k = [this.cur, this.next].find(x => x?.gen === m.gen); if (!k) return;
    if (m.t === 'track') { k.info = m; this.ask(k, 0, -1); this.ask(k, 1, 0); } else if (m.t === 'progress') { k.done = m.done; this.stats = { ...this.stats, bytes: m.bytes, ms: m.ms, complete: m.complete }; if (k.info && !k.flat && !k.hook && m.done > k.info.hookBar) this.ask(k, k.info.hookBar, k.info.hookBar - 1); }
    else if (m.t === 'sting') k.sting = this.buf(m.ch, m.rate);
    else if (m.t === 'bar') { const c = m.ch, R = this.g.ctx.sampleRate, pair = (p: (Float32Array | null)[]) => { const f = p.find(x => x); return f ? this.buf(p.map(x => x ?? new Float32Array(f.length)), R) : null; }, b = (k.flat ? [c] : [[c[0]], [c[1], c[2]], [c[3], c[4]]]).map(pair); k.asked.delete(m.bar); k.bufs.set(m.bar, b); if (m.bar === k.info?.hookBar && !k.flat) k.hook = b; }
    this.tick();
  }
  private buf(ch: Float32Array[], rate: number) { const b = this.g.ctx.createBuffer(ch.length, ch[0].length, rate); ch.forEach((x, i) => b.copyToChannel(x as Float32Array<ArrayBuffer>, i)); return b; }
  private ask(k: Track, bar: number, prev: number) { if (k.bufs.has(bar) || k.asked.has(bar)) return; k.asked.add(bar); this.send({ t: 'bar', gen: k.gen, bar, prev }); }
  private follow(bar: number, i: TrackMsg) { return bar >= i.bars ? i.loopBar + 1 : bar + 1; } // bar number `bars` is the loop's first bar with the ending ringing through it
  /** Called often. Keeps at least two bars scheduled so a busy main thread cannot starve the music. */
  tick() {
    const t = this.g.ctx.currentTime, x = this.next; this.old = this.old.filter(d => { if (d.time > t) return true; d.out.forEach(o => o.disconnect()); return false; });
    if (x?.info && x.bufs.has(0) && x.bufs.has(1) && this.safe(x, x.info)) { const at = this.deck ? this.grid(4, 0.04) : t + 0.06; if (this.deck) this.retire(this.deck, at, 0.25); this.deck = new Deck(this.g, x.flat ? [this.flat] : this.stems.map(s => s.g), 0, at, 0.005); this.cur = x; this.next = null; this.applied = -1; this.send({ t: 'drop', keep: x.gen }); }
    const d = this.deck, k = this.cur, i = k?.info; if (d && k && i) {
      while (d.live.length && d.live[0].end < t) d.live.shift(); const len = i.barLen / this.g.ctx.sampleRate;
      while (d.time < t + Math.max(2.6, len * 1.6)) { const b = k.bufs.get(d.bar) ?? (d.bar === i.hookBar ? k.hook : null); if (!b) break; if (d.time < t + 0.01) { if (!k.bufs.has(this.follow(d.bar, i))) break; /* starved: rebuild a cushion before going on */ this.stats.late++; d.time = t + 0.05; } const src: AudioBufferSourceNode[] = []; b.forEach((q, n) => { if (!q) return; const s = this.g.ctx.createBufferSource(); s.buffer = q; s.connect(d.out[n]); s.start(d.time); src.push(s); }); d.live.push({ src, end: d.time + len }); d.marks.push({ t: d.time, bar: d.bar }); if (d.marks.length > 6) d.marks.shift(); d.time += len; k.bufs.delete(d.bar); d.prev = d.bar; d.bar = this.follow(d.bar, i); }
      let p = d.prev, b = d.bar; for (let n = 0; n < (len > 2.4 ? 1 : 2); n++) { this.ask(k, b, p); p = b; b = this.follow(b, i); }
    }
    const I = t < this.boostUntil ? 1 : this.I; if (Math.abs(I - this.applied) > 0.03) this.shape(I);
  }
  /** Enough rendered that playback cannot catch up with a slow phone's renderer. */
  private safe(x: Track, i: TrackMsg) { const heard = x.done * i.barLen / this.g.ctx.sampleRate, speed = heard / Math.max(0.05, (performance.now() - x.t0) / 1000); return x.done > i.bars || (x.done >= 4 && (speed > 1.4 || x.done >= i.bars * (1 - 0.8 * speed))); }
  private shape(I: number) {
    const up = I > this.applied, at = up && this.applied >= 0 ? this.grid(1, 0) : this.g.ctx.currentTime, tau = up ? 0.12 : 0.9; this.applied = I; const s = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, set = (p: AudioParam, v: number) => { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, tau); };
    set(this.stems[0].g.gain, 0.7 + 0.3 * s(I / 0.35)); set(this.stems[0].f!.frequency, 420 * Math.pow(47, s(I / 0.28))); set(this.stems[1].g.gain, 0.8 + 0.2 * s(I / 0.5)); set(this.stems[2].g.gain, s((I - 0.22) / 0.36));
  }
  set intensity(v: number) { this.I = Math.max(0, Math.min(1, v)); }
  get beatLen() { return this.cur?.info ? this.cur.info.barLen / this.g.ctx.sampleRate / 4 : 0.5; }
  /** Next time that falls on a multiple of `beats` within the bar, at least `min` seconds away. */
  grid(beats: number, min = 0.015): number { const t = this.g.ctx.currentTime + min, d = this.deck; if (!d || !d.marks.length) return t; let m = d.marks[0]; for (const x of d.marks) if (x.t <= t) m = x; const u = beats * this.beatLen; return Math.max(t, m.t + Math.ceil((t - m.t) / u - 1e-6) * u); }
  /** Goal: on the next beat, cut to the hook with the sting over it. Returns when it lands. */
  goal(): number {
    const at = this.grid(1, 0.05), k = this.cur, i = k?.info, d = this.deck; this.boostUntil = at + 9; if (!d || !k || !i || k.flat || !k.hook) return at;
    this.retire(d, at, 0.012); const n = new Deck(this.g, this.stems.map(s => s.g), i.hookBar, at, 0.003); n.prev = i.hookBar - 1; this.deck = n;
    if (k.sting) { const s = this.g.ctx.createBufferSource(), v = this.g.ctx.createGain(); s.buffer = k.sting; v.gain.value = 1.05; s.connect(v).connect(this.g.direct); s.start(at); for (const q of [0, 1, 2]) { const p = n.out[q].gain; p.cancelScheduledValues(at); p.setValueAtTime(0, at); p.linearRampToValueAtTime(q === 0 ? 0.55 : 0.3, at + 0.003); p.setTargetAtTime(1, at + Math.max(1.2, k.sting.duration * 0.45), 0.25); } } // the fanfare gets the room, then the band piles back in
    this.applied = -1; this.shape(1); this.tick(); return at;
  }
  get heldBytes() { const seen = new Set<AudioBuffer>(), add = (b: (AudioBuffer | null)[]) => { for (const x of b) if (x) seen.add(x); }; for (const k of [this.cur, this.next]) if (k) { k.bufs.forEach(add); if (k.hook) add(k.hook); add([k.sting]); } this.deck?.live.forEach(l => add(l.src.map(s => s.buffer))); let n = 0; for (const x of seen) n += x.length * x.numberOfChannels * 4; return n; }
}
