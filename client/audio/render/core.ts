// Renders music, stings, jingles and effects in small slices. Lives in a worker; runs on the main thread if there is none.
import { Engine, barSamples, buildKit } from '../synth/engine.ts';
import type { Song } from '../synth/song.ts';
import { SFX, makeSfx } from '../sfx/bank.ts';
import { song } from '../tracks/index.ts';
import { JINGLES, jingle } from '../tracks/jingles.ts';
import { up32 } from './resample.ts';
import type { FromCore, ToCore } from './protocol.ts';
const SLICE = 1536, SILENT = 1.5e-4;
const now = () => performance.now();
export function toPcm(x: Float32Array): Int16Array | null { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } if (m < SILENT) return null; const y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.round(x[i] * 32767); return y; }
interface Job { gen: number; song: Song; flat: boolean; bars: (Int16Array | null)[][]; barLen: number; bytes: number; ms: number; it: Generator<void, void>; }
export class Core {
  private rate = 48000; private lite = false; private job: Job | null = null; private want: { gen: number; bar: number; prev: number }[] = []; private side: Generator<void, void> | null = null; private jq: string[] = []; private jit: Generator<void, void> | null = null; private ahead = 0;
  constructor(private post: (m: FromCore, tr: Transferable[]) => void) {}
  private get sr() { return this.lite ? this.rate * 2 / 3 : this.rate; }
  handle(m: ToCore) {
    if (m.t === 'init') { this.rate = m.rate; this.lite = m.lite && m.rate % 3 === 0; }
    else if (m.t === 'track') { const s = song(m.id), barLen = barSamples(s, this.sr), j: Job = { gen: m.gen, song: s, flat: m.flat, bars: [], barLen, bytes: 0, ms: 0, it: undefined! }; j.it = this.music(j); this.job = j; this.want = []; this.ahead = 0; this.post({ t: 'track', gen: m.gen, id: m.id, bars: s.m.bars, loopBar: s.m.loopBar, hookBar: s.m.hookBar, barLen: this.lite ? barLen * 1.5 : barLen, bpm: s.m.bpm }, []); }
    else if (m.t === 'bar') this.want.push(m); else if (m.t === 'sfx') this.side ??= this.sfx(); else if (m.t === 'jingle' && !this.jq.includes(m.name)) this.jq.push(m.name);
    this.serve();
  }
  /** Do a few ms of work, most urgent first. False when there is nothing left. */
  step(): boolean {
    this.serve(); const j = this.job, t = now();
    // Music leads until it is comfortably ahead of the needle, then effects, then the rest of the track.
    const hungry = j && j.bars.length < Math.min(this.ahead + 4, j.song.m.bars + 1);
    if (this.jq.length || this.jit) { this.jit ??= this.jing(this.jq.shift()!); if (this.jit.next().done) this.jit = null; return true; }
    if (j && (hungry || !this.side)) { if (j.it.next().done) { this.job = { ...j, it: idle() }; if (!this.side) return this.over(j); } j.ms += now() - t; return true; }
    if (this.side) { if (this.side.next().done) this.side = null; return true; }
    return false;
  }
  private over(j: Job) { void j; return this.want.length > 0; }
  private serve() {
    const j = this.job; this.want = this.want.filter(w => {
      if (!j || w.gen !== j.gen) return false; const b = j.bars[w.bar]; this.ahead = Math.max(this.ahead, w.bar); if (!b) return true; const p = j.bars[w.prev] ?? null;
      const ch = b.map((x, k) => { if (this.lite) return x || p?.[k] ? up32(x, p?.[k] ?? null, j.barLen) : null; if (!x) return null; const f = new Float32Array(x.length); for (let i = 0; i < f.length; i++) f[i] = x[i] / 32767; return f; });
      this.post({ t: 'bar', gen: w.gen, bar: w.bar, ch }, ch.filter(x => x).map(x => x!.buffer as ArrayBuffer)); return false;
    });
  }
  private *music(j: Job): Generator<void, void> {
    const s = j.song, sr = this.sr, kit = yield* buildKit(s, sr), e = new Engine(s, kit, sr), n = j.barLen, buf = [0, 1, 2, 3, 4].map(() => new Float32Array(n)); let head: Float32Array[] | null = null; const F = 256;
    for (let b = 0; b <= s.m.bars; b++) {
      for (let o = 0; o < n; o += SLICE) { e.render(buf, o, Math.min(SLICE, n - o)); yield; }
      let ch = buf; if (j.flat) { const [L, R] = [new Float32Array(n), new Float32Array(n)]; for (let i = 0; i < n; i++) { L[i] = buf[0][i] + buf[1][i] + buf[3][i]; R[i] = buf[0][i] + buf[2][i] + buf[4][i]; } ch = [L, R]; }
      // The last bar is the loop's first bar again, with the ending's tails in it. Ease its final samples onto the cached one so what follows joins exactly.
      if (b === s.m.loopBar) head = ch.map(x => x.slice(n - F)); if (b === s.m.bars && head) ch.forEach((x, k) => { for (let i = 0; i < F; i++) x[n - F + i] += (head![k][i] - x[n - F + i]) * i / F; });
      const pcm = ch.map(toPcm); j.bars.push(pcm); for (const p of pcm) if (p) j.bytes += p.byteLength; this.post({ t: 'progress', gen: j.gen, done: b + 1, bytes: j.bytes, ms: j.ms, complete: false }, []); yield;
    }
    if (s.stingBars && !j.flat) { const g = new Engine(s, kit, sr, s.m.bars, false), N = n * s.stingBars, c = [0, 1, 2, 3, 4].map(() => new Float32Array(N)); for (let o = 0; o < N; o += SLICE) { g.render(c, o, Math.min(SLICE, N - o)); yield; } const out = fold(c, sr); j.bytes += out[0].byteLength * 2; this.post({ t: 'sting', gen: j.gen, ch: out, rate: sr }, out.map(x => x.buffer as ArrayBuffer)); }
    this.post({ t: 'progress', gen: j.gen, done: s.m.bars + 1, bytes: j.bytes, ms: j.ms, complete: true }, []);
  }
  private *jing(name: string): Generator<void, void> {
    if (!(name in JINGLES)) return; const s = jingle(name), sr = this.sr, kit = yield* buildKit(s, sr), e = new Engine(s, kit, sr, 0, false), N = barSamples(s, sr) * s.m.bars, c = [0, 1, 2, 3, 4].map(() => new Float32Array(N)); for (let o = 0; o < N; o += SLICE) { e.render(c, o, Math.min(SLICE, N - o)); yield; } const out = fold(c, sr);
    this.post({ t: 'jingle', name, ch: out, rate: this.sr }, out.map(x => x.buffer as ArrayBuffer));
  }
  private *sfx(): Generator<void, void> { const t = now(); for (const [name, d] of Object.entries(SFX)) for (let i = 0; i < d.n; i++) { const { ch, sr } = makeSfx(name, i, this.sr); this.post({ t: 'sfx', name, i, ch, rate: sr, loop: !!d.loop }, ch.map(x => x.buffer as ArrayBuffer)); yield; } this.post({ t: 'sfxDone', ms: now() - t }, []); }
}
function* idle(): Generator<void, void> { /* nothing left to render */ }
/** Five stem channels to stereo, with the end faded. */
export function fold(c: Float32Array[], sr: number): Float32Array[] { const N = c[0].length, L = new Float32Array(N), R = new Float32Array(N), f = Math.round(0.35 * sr); for (let i = 0; i < N; i++) { const g = Math.min(1, (N - i) / f); L[i] = (c[0][i] + c[1][i] + c[3][i]) * g; R[i] = (c[0][i] + c[2][i] + c[4][i]) * g; } return [L, R]; }
