// Renders music, stings, jingles and effects in small slices. Lives in a worker; runs on the main thread if there is none.
import { Engine, barSamples, buildKit } from '../synth/engine.ts';
import type { Song } from '../synth/song.ts';
import { SFX, makeSfx } from '../sfx/bank.ts'; import { groupOf, type SfxGroup } from '../sfx/groups.ts';
import { song } from '../tracks/index.ts';
import { JINGLES, jingle } from '../tracks/jingles.ts';
import { pack, size, unpack, type Packed } from './codec.ts';
import { up32 } from './resample.ts';
import type { FromCore, ToCore } from './protocol.ts';
const SLICE = 1536;
const now = () => performance.now();
interface Job { gen: number; song: Song; flat: boolean; bars: (Packed | null)[][]; barLen: number; bytes: number; ms: number; it: Generator<void, void>; }
export class Core {
  private rate = 48000; private lite = false; private job: Job | null = null; private kept: Job | null = null; private want: { gen: number; bar: number; prev: number }[] = []; private side: Generator<void, void> | null = null; private sq: SfxGroup[] = []; private jq: string[] = []; private jit: Generator<void, void> | null = null; private ahead = 0;
  constructor(private post: (m: FromCore, tr: Transferable[]) => void) {}
  private get sr() { return this.lite ? this.rate * 2 / 3 : this.rate; }
  handle(m: ToCore) {
    if (m.t === 'init') { this.rate = m.rate; this.lite = m.lite && m.rate % 3 === 0; }
    else if (m.t === 'track') { const s = song(m.id), barLen = barSamples(s, this.sr), j: Job = { gen: m.gen, song: s, flat: m.flat, bars: [], barLen, bytes: 0, ms: 0, it: undefined! }; j.it = this.music(j); if (this.job && this.job.bars.length > 4) this.kept = { ...this.job, it: idle() }; this.job = j; this.ahead = 0; // the outgoing track stays on tap until its replacement is playing
      this.post({ t: 'track', gen: m.gen, id: m.id, bars: s.m.bars, loopBar: s.m.loopBar, hookBar: s.m.hookBar, barLen: this.lite ? barLen * 1.5 : barLen, bpm: s.m.bpm }, []); }
    else if (m.t === 'drop') { if (this.kept?.gen !== m.keep) this.kept = null; } else if (m.t === 'bar') this.want.push(m); else if (m.t === 'sfx') this.sq.push(m.group); else if (m.t === 'jingle' && !this.jq.includes(m.name)) this.jq.push(m.name);
    this.serve();
  }
  /** Do a few ms of work, most urgent first. False when there is nothing left. */
  step(): boolean {
    this.serve(); if (!this.side && this.sq.length) this.side = this.sfx(this.sq.shift()!); const j = this.job, t = now();
    // Music leads until it is comfortably ahead of the needle, then effects, then the rest of the track.
    const hungry = j && j.bars.length < Math.min(this.ahead + 4, j.song.m.bars + 1);
    if (this.jq.length || this.jit) { this.jit ??= this.jing(this.jq.shift()!); if (this.jit.next().done) this.jit = null; return true; }
    if (j && (hungry || !this.side)) { if (j.it.next().done) { this.job = { ...j, it: idle() }; if (!this.side) return this.over(j); } j.ms += now() - t; return true; }
    if (this.side) { if (this.side.next().done) this.side = null; return true; }
    return false;
  }
  private over(j: Job) { void j; return this.want.length > 0; }
  private serve() {
    this.want = this.want.filter(w => {
      const j = [this.job, this.kept].find(x => x?.gen === w.gen); if (!j) return false; const b = j.bars[w.bar]; if (j === this.job) this.ahead = Math.max(this.ahead, w.bar); if (!b) return j === this.job; const p = j.bars[w.prev] ?? null;
      const ch = b.map((x, k) => { const q = p?.[k]; if (this.lite) return x || q ? up32(x && unpack(x), q ? unpack(q) : null, j.barLen) : null; return x && unpack(x); });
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
      const pcm = ch.map(x => pack(x)); j.bars.push(pcm); for (const p of pcm) if (p) j.bytes += size(p); this.post({ t: 'progress', gen: j.gen, done: b + 1, bytes: j.bytes, ms: j.ms, complete: false }, []); yield;
    }
    if (s.stingBars && !j.flat) { const g = new Engine(s, kit, sr, s.m.bars, false), N = n * s.stingBars, c = [0, 1, 2, 3, 4].map(() => new Float32Array(N)); for (let o = 0; o < N; o += SLICE) { g.render(c, o, Math.min(SLICE, N - o)); yield; } const out = fold(c, sr); this.post({ t: 'sting', gen: j.gen, ch: out, rate: sr }, out.map(x => x.buffer as ArrayBuffer)); }
    this.post({ t: 'progress', gen: j.gen, done: s.m.bars + 1, bytes: j.bytes, ms: j.ms, complete: true }, []);
  }
  private *jing(name: string): Generator<void, void> {
    if (!(name in JINGLES)) return; const s = jingle(name), sr = this.sr, kit = yield* buildKit(s, sr), e = new Engine(s, kit, sr, 0, false), N = barSamples(s, sr) * s.m.bars, c = [0, 1, 2, 3, 4].map(() => new Float32Array(N)); for (let o = 0; o < N; o += SLICE) { e.render(c, o, Math.min(SLICE, N - o)); yield; } const out = fold(c, sr);
    this.post({ t: 'jingle', name, ch: out, rate: this.sr }, out.map(x => x.buffer as ArrayBuffer));
  }
  private *sfx(group: SfxGroup): Generator<void, void> { let ms = 0; for (const [name, d] of Object.entries(SFX)) if (groupOf(name) === group) for (let i = 0; i < d.n; i++) { const t = now(), { ch, sr } = makeSfx(name, i, this.rate, this.lite); ms += now() - t; this.post({ t: 'sfx', name, i, ch, rate: sr, loop: !!d.loop }, ch.map(x => x.buffer as ArrayBuffer)); yield; } this.post({ t: 'sfxDone', group, ms }, []); }
}
function* idle(): Generator<void, void> { /* nothing left to render */ }
/** Five stem channels to stereo, with the end faded. */
export function fold(c: Float32Array[], sr: number): Float32Array[] { const N = c[0].length, L = new Float32Array(N), R = new Float32Array(N), f = Math.round(0.35 * sr); for (let i = 0; i < N; i++) { const g = Math.min(1, (N - i) / f); L[i] = (c[0][i] + c[1][i] + c[3][i]) * g; R[i] = (c[0][i] + c[2][i] + c[4][i]) * g; } return [L, R]; }
