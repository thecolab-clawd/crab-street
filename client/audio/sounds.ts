// Effects playback: round robin, placement, and a cap on how much can sound at once.
import type { Graph } from './graph.ts';
import type { FromCore } from './render/protocol.ts';
export interface Listener { x: number; y: number; z: number; /** camera's right-hand direction on the ground */ rx: number; rz: number; /** local player's index, if any */ me?: number; }
export interface PlayOpts { x?: number; y?: number; z?: number; gain?: number; rate?: number; vary?: number; at?: number; bus?: GainNode; pri?: number; pan?: number; }
export interface Loop { g: GainNode; p?: StereoPannerNode; s: AudioBufferSourceNode; }
const MAX = 30;
export class Sounds {
  private bank = new Map<string, AudioBuffer[]>(); private last = new Map<string, number>(); private when = new Map<string, number>(); private live: { s: AudioBufferSourceNode; g: GainNode; pri: number; end: number }[] = []; ear: Listener = { x: 0, y: 11, z: 17, rx: 1, rz: 0 }; bytes = 0;
  constructor(readonly g: Graph) {}
  recv(m: Extract<FromCore, { t: 'sfx' }>) { const b = this.g.ctx.createBuffer(m.ch.length, m.ch[0].length, m.rate); m.ch.forEach((x, i) => { b.copyToChannel(x as Float32Array<ArrayBuffer>, i); this.bytes += x.byteLength; }); let a = this.bank.get(m.name); if (!a) this.bank.set(m.name, (a = [])); a[m.i] = b; }
  /** Forget sounds of places we are not in. */
  drop(f: (n: string) => boolean) { for (const [n, a] of this.bank) if (f(n)) { for (const b of a) if (b) this.bytes -= b.length * b.numberOfChannels * 4; this.bank.delete(n); } }
  has(n: string) { return this.bank.has(n); }
  /** Never the same variation twice running, and a few cents and tenths of a dB either way. */
  private pick(n: string) { const a = this.bank.get(n)?.filter(Boolean); if (!a?.length) return null; const l = this.last.get(n) ?? -1; let i = (Math.random() * a.length) | 0; if (a.length > 1 && i === l) i = (i + 1) % a.length; this.last.set(n, i); return a[i]; }
  place(x: number, z: number, y = 0): [number, number] { const e = this.ear, dx = x - e.x, dz = z - e.z, dy = y - e.y, d = Math.sqrt(dx * dx + dy * dy + dz * dz), near = Math.sqrt(e.y * e.y + 100); return [Math.max(-0.85, Math.min(0.85, (dx * e.rx + dz * e.rz) / (6 + d * 0.55))), 1 / (1 + Math.pow(Math.max(0, d - near) / 16, 1.4))]; }
  /** False if it did not play. `gap` seconds must pass between two of the same. */
  play(n: string, o: PlayOpts = {}, gap = 0): boolean {
    const c = this.g.ctx, t = c.currentTime; if (c.state !== 'running' && !('startRendering' in c)) return false; if (gap && t - (this.when.get(n) ?? -9) < gap) return false; const b = this.pick(n); if (!b) return false; this.when.set(n, t);
    this.live = this.live.filter(v => v.end > t); const pri = o.pri ?? 1; if (this.live.length >= MAX) { let w = this.live[0]; for (const v of this.live) if (v.pri < w.pri) w = v; if (w.pri > pri) return false; w.g.gain.setTargetAtTime(0, t, 0.01); try { w.s.stop(t + 0.05); } catch { /* already over */ } this.live.splice(this.live.indexOf(w), 1); }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; const v = o.vary ?? 0.04; s.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * v); let gain = (o.gain ?? 1) * (1 + (Math.random() - 0.5) * 0.12 * (v ? 1 : 0)), pan = o.pan ?? 0;
    if (o.x !== undefined) { const [p, a] = this.place(o.x, o.z ?? 0, o.y); pan = p; gain *= a; } g.gain.value = gain; s.connect(g); if ((pan || o.x !== undefined) && b.numberOfChannels === 1) { g.gain.value = gain * 1.414; const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(o.bus ?? this.g.sfx); } else g.connect(o.bus ?? this.g.sfx); // a panner takes 3 dB off a centred mono source; give it back so placed and unplaced sounds match
    const at = Math.max(t, o.at ?? t); s.start(at); this.live.push({ s, g, pri, end: at + b.duration / s.playbackRate.value }); return true;
  }
  loop(n: string, bus: GainNode, gain = 0, rate = 1, panned = false): Loop | null { const b = this.pick(n); if (!b) return null; const c = this.g.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); let p: StereoPannerNode | undefined; if (panned) { p = c.createStereoPanner(); g.connect(p).connect(bus); } else g.connect(bus); s.start(0, Math.random() * b.duration); return { g, p, s }; }
  end(l: Loop, tau = 0.08) { const t = this.g.ctx.currentTime; l.g.gain.setTargetAtTime(0, t, tau); l.s.stop(t + tau * 7); }
}
