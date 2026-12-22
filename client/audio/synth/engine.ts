// Turns a Song into mastered stems, a slice at a time. Deterministic: any bar renders the same way on any pass.
import { Biquad, Rng, clamp, db, sat } from './dsp.ts';
import { Chorus, Echo, Master, Reverb, Spring } from './fx.ts';
import type { Ev, Song, Strip } from './song.ts';
import type { Voice } from './voices.ts';

const B = 64;
class ShotVoice implements Voice {
  private p = 0; private f = 1; constructor(private x: Float32Array, private g: number, private rate: number, private pan: number, private lp: number) {} private z = 0; choked = false;
  render(L: Float32Array, R: Float32Array, at: number, n: number): boolean {
    const { x, g, rate, lp } = this, pl = g * (1 - Math.max(0, this.pan)), pr = g * (1 + Math.min(0, this.pan)); let p = this.p, z = this.z;
    for (let i = at, e = at + n; i < e; i++) { const k = p | 0; if (k + 1 >= x.length) return false; let v = x[k] + (x[k + 1] - x[k]) * (p - k); z += (v - z) * lp; v = z; if (this.choked) { this.f *= 0.995; v *= this.f; } L[i] += v * pl; R[i] += v * pr; p += rate; }
    this.p = p; this.z = z; return this.f > 0.001;
  }
}
interface Chan { s: Strip; name: string; gain: number; mono: boolean; L: Float32Array; R: Float32Array; voices: { v: Voice; at: number }[]; fl: Biquad[]; fr: Biquad[]; lpf?: [Biquad, Biquad]; hpf?: [Biquad, Biquad]; cho?: Chorus; env: number; idle: number; chokes: Record<string, ShotVoice>; auto: Song['autos']; }
class StemFx { rL = new Float32Array(B); rR = new Float32Array(B); dL = new Float32Array(B); dR = new Float32Array(B); rev?: Reverb; echo?: Echo; sp?: [Spring, Spring]; quiet = 1e9; }

export const barSamples = (song: Song, sr: number) => Math.round(240 / song.m.bpm * sr / 6) * 6; // whole samples at every rate we use
/** Render drum one-shots. Slow-ish, so it is a separate step that can be spread out. */
export function* buildKit(song: Song, sr: number): Generator<void, Record<string, Float32Array[]>> { const out: Record<string, Float32Array[]> = {}; let k = 0; for (const [name, { mk, n }] of Object.entries(song.kit)) { out[name] = []; for (let i = 0; i < n; i++) { out[name].push(mk(sr, new Rng(song.m.seed * 77 + ++k * 13 + i))); yield; } } return out; }

export class Engine {
  private wrapAt: number; private wrapTo: number; readonly bar: number; pos: number; private chans: Chan[]; /** The low stem is mono, so its room lives with the groove stem: two sets of effects, not three. */ private fx = [new StemFx(), new StemFx()]; private evs: { t: number; e: Ev }[]; private next = 0; private ducks: number[]; private dk = 0; private lastKick = -1e9; private duckSm = 0; private master: Master; private eqs: Biquad[][]; private warm: number; private byName = new Map<string, Chan>(); private buf = [0, 1, 2, 3, 4].map(() => new Float32Array(B));
  /** Channels: [low mono, groove L, groove R, hype L, hype R]. */
  constructor(private song: Song, private kit: Record<string, Float32Array[]>, private sr: number, startBar = 0, wrap = true) {
    this.wrapAt = wrap ? song.m.bars * barSamples(song, sr) : Infinity; this.wrapTo = song.m.loopBar * barSamples(song, sr);
    const m = song.m; this.bar = barSamples(song, sr); const st = this.bar / 16; this.pos = startBar * this.bar;
    this.evs = song.ev.map(e => { const s = song.strips[e.strip]; if (!s) throw new Error(`${m.id}: no strip ${e.strip}`); const f = e.step - Math.floor(e.step), odd = (Math.floor(e.step) & 1) === 1, sw = odd ? (s.swing ?? m.swing) : f > 0 ? f * (s.swing ?? m.swing) : 0; const r = new Rng(e.seed * 31 + 7); r.next(); const down = e.step % 16 === 0; const j = clamp(r.gauss() * (s.loose ?? 3) * (down ? 0.4 : 1) + (s.push ?? 0), -9, 40);
      return { t: Math.max(0, Math.round((e.step + sw) * st + j * sr / 1000)), e: { ...e, vel: clamp(e.vel * (1 + r.gauss() * 0.06), 0.05, 1), dur: e.len * st / sr } }; }).sort((a, b) => a.t - b.t);
    if (wrap) { const L = this.wrapAt - this.wrapTo; for (const x of this.evs.filter(x => x.e.step >= m.loopBar * 16 && x.t < this.wrapTo)) this.evs.push({ t: x.t + L, e: x.e }); this.evs = this.evs.filter(x => x.t < this.wrapAt).sort((a, b) => a.t - b.t); } // notes that anticipate the loop's downbeat belong to the last bar too
    this.next = this.evs.findIndex(x => x.t >= this.pos - (startBar ? 0.01 * sr : 0)); if (this.next < 0) this.next = this.evs.length;
    this.ducks = [...new Set(song.ducks)].sort((a, b) => a - b).map(s => s * st);
    this.chans = Object.entries(song.strips).map(([name, s]) => {
      const mk = () => { const a: Biquad[] = []; if (s.hp) a.push(new Biquad('hp', s.hp, 0, 0.7, sr)); for (const [t, f, g, q] of s.eq ?? []) a.push(new Biquad(t, f, g, q, sr)); if (s.lp) a.push(new Biquad('lp', s.lp, 0, 0.7, sr)); return a; };
      return { s, name, gain: db(song.levels[name] ?? -20), mono: s.inst ? !!s.inst.mono : true, L: new Float32Array(B), R: new Float32Array(B), voices: [], fl: mk(), fr: mk(), cho: s.chorus ? new Chorus(sr, this.lockRate(s.chorus[0]), 0.0022, s.chorus[1]) : undefined, env: 0, idle: 1e9, chokes: {}, auto: song.autos.filter(a => a.strip === name) };
    });
    for (const c of this.chans) this.byName.set(c.name, c);
    this.fx.forEach((f, i) => { const on = (k: 'rev' | 'del') => this.chans.some(c => (c.s.stem === 2 ? 1 : 0) === i && (c.s[k] || c.auto.some(a => a.param === k))); if (on('rev')) { f.rev = new Reverb(sr, ...m.rev); if (m.spring) f.sp = [new Spring(sr, 0.62, 0.043), new Spring(sr, 0.58, 0.051)]; } if (on('del')) f.echo = new Echo(Math.round(m.echo[0] * st), m.echo[1], m.echo[2]); });
    this.master = new Master(sr, 5, { gain: db(song.levels._master ?? 0), thresh: m.master?.thresh ?? 0.16, ratio: m.master?.ratio ?? 1.8, ceil: 0.84 });
    this.eqs = Array.from({ length: 5 }, () => [new Biquad('hp', 28, 0, 0.75, sr), new Biquad('pk', 125, 2.5, 0.8, sr), new Biquad('pk', 700, -2, 0.6, sr), new Biquad('lp', 14500, 0, 0.6, sr), ...(m.master?.eq ?? []).map(([t, f, g, q]) => new Biquad(t, f, g, q, sr))]); this.warm = this.master.latency;
  }
  /** Whole cycles per loop, so modulation is continuous where the track wraps. */
  private lockRate(f: number) { const T = (this.song.m.bars - this.song.m.loopBar) * this.bar / this.sr; return Math.max(1, Math.round(f * T)) / T; }
  private start(c: Chan, e: Ev, at: number) {
    let v: Voice; const s = c.s;
    if (e.kit) {
      const set = this.kit[e.kit]; if (!set) throw new Error(`${this.song.m.id}: no drum ${e.kit}`); const r = new Rng(e.seed * 17 + 3); r.next(); const k = Math.floor(r.next() * set.length);
      const sv = new ShotVoice(set[k], Math.pow(e.vel, 1.25) * (e.gain ?? 1), (e.rate ?? 1) * (1 + 0.006 * r.bi()), e.pan ?? 0, e.vel > 0.9 ? 1 : 0.35 + 0.65 * e.vel); // softer hits are duller, not just quieter
      if (e.choke) { const o = c.chokes[e.choke]; if (o) o.choked = true; c.chokes[e.choke] = sv; } v = sv;
    } else v = s.inst!(e, this.sr);
    c.voices.push({ v, at }); c.idle = 0;
  }
  private autoVal(c: Chan, param: string, step: number): number | undefined { let v: number | undefined; for (const a of c.auto) if (a.param === param && step >= a.s0 && step < a.s1) { const u = (step - a.s0) / (a.s1 - a.s0); v = a.v0 > 0 && a.v1 > 0 && param !== 'gain' ? a.v0 * Math.pow(a.v1 / a.v0, u) : a.v0 + (a.v1 - a.v0) * u; } return v; }
  /** Fill five channel arrays with the next n samples. */
  render(out: Float32Array[], off: number, n: number) {
    const buf = this.buf, mono = [true, false, false, false, false], { sr } = this, st = this.bar / 16;
    for (let done = 0; done < n;) {
      if (this.pos >= this.wrapAt) { this.pos = this.wrapTo; this.next = this.evs.findIndex(x => x.t >= this.pos); this.dk = this.ducks.findIndex(x => x >= this.pos); if (this.dk < 0) this.dk = this.ducks.length; this.lastKick -= this.wrapAt - this.wrapTo; }
      const m = Math.min(B, n - done, this.wrapAt - this.pos), end = this.pos + m, step = this.pos / st; for (const b of buf) b.fill(0);
      while (this.next < this.evs.length && this.evs[this.next].t < end) { const { t, e } = this.evs[this.next++]; this.start(this.byName.get(e.strip)!, e, Math.max(0, t - this.pos)); }
      while (this.dk < this.ducks.length && this.ducks[this.dk] < end) this.lastKick = this.ducks[this.dk++];
      const since = (this.pos - this.lastKick) / sr, dkT = since < 0 || since > 0.6 ? 0 : Math.exp(-Math.pow(since / 0.11, 1.5)), d0 = this.duckSm, d1 = (this.duckSm += (dkT - d0) * 0.45);
      for (const c of this.chans) {
        const { s, L, R } = c, f = this.fx[s.stem === 2 ? 1 : 0]; if (!c.voices.length) { c.idle += m; if (c.idle > sr * 0.3) continue; } L.fill(0); R.fill(0);
        for (let i = 0; i < c.voices.length; i++) { const v = c.voices[i]; if (!v.v.render(L, R, v.at, m - v.at)) { c.voices.splice(i--, 1); } else v.at = 0; }
        const mo = c.mono; for (const b of c.fl) b.run(L, m); if (!mo) for (const b of c.fr) b.run(R, m);
        if (c.auto.length) for (const k of ['lp', 'hp'] as const) { const v = this.autoVal(c, k, step); const key = k === 'lp' ? 'lpf' : 'hpf'; if (v !== undefined) { const p = (c[key] ??= [new Biquad(), new Biquad()]); for (const q of p) q.set(k, v, 0, 0.9, sr); p[0].run(L, m); if (!mo) p[1].run(R, m); } else c[key] = undefined; }
        const dr = s.drive ?? 0; if (dr) { const g = 1 / Math.pow(dr, 0.6); for (let i = 0; i < m; i++) L[i] = sat(L[i] * dr) * g; if (!mo) for (let i = 0; i < m; i++) R[i] = sat(R[i] * dr) * g; }
        if (s.comp) { let e = c.env; const at = 1 - Math.exp(-1 / (0.004 * sr)), rl = 1 - Math.exp(-1 / (0.09 * sr)); for (let i = 0; i < m; i++) { const p = mo ? Math.abs(L[i]) : Math.max(Math.abs(L[i]), Math.abs(R[i])); e += (p - e) * (p > e ? at : rl); const g = e > 0.25 ? Math.pow(e / 0.25, -s.comp) : 1; L[i] *= g; R[i] *= g; } c.env = e; }
        if (mo) R.set(L);
        c.cho?.run(L, R, m, this.pos);
        const g = c.gain * (this.autoVal(c, 'gain', step) ?? 1), pan = s.pan ?? 0, gl = g * (1 - Math.max(0, pan)), gr = g * (1 + Math.min(0, pan)), rv = this.autoVal(c, 'rev', step) ?? s.rev ?? 0, dl = this.autoVal(c, 'del', step) ?? s.del ?? 0, dq = s.duck ? 1 - db(-s.duck) : 0;
        const oL = buf[s.stem === 0 ? 0 : s.stem * 2 - 1], oR = buf[s.stem === 0 ? 0 : s.stem * 2];
        const qs = dq * (d1 - d0) / m; let q = 1 - dq * d0; for (let i = 0; i < m; i++) { L[i] *= gl * q; R[i] *= gr * q; q -= qs; }
        if (s.stem === 0) for (let i = 0; i < m; i++) oL[i] += (L[i] + R[i]) * 0.5; else for (let i = 0; i < m; i++) { oL[i] += L[i]; oR[i] += R[i]; }
        if (rv) { const { rL, rR } = f; for (let i = 0; i < m; i++) { rL[i] += L[i] * rv; rR[i] += R[i] * rv; } } if (dl) { const { dL, dR } = f; for (let i = 0; i < m; i++) { dL[i] += L[i] * dl; dR[i] += R[i] * dl; } }
        if (rv || dl) f.quiet = 0;
      }
      for (let k = 0; k < 2; k++) {
        const f = this.fx[k]; f.quiet += m; if (f.quiet < sr * 6) {
          const oL = buf[k * 2 + 1], oR = buf[k * 2 + 2];
          if (f.echo) { f.echo.run(f.dL, f.dR, oL, oR, m, 1); if (f.rev) for (let i = 0; i < m; i++) { f.rL[i] += f.dL[i] * 0.25; f.rR[i] += f.dR[i] * 0.25; } }
          if (f.sp) { f.sp[0].run(f.rL, oL, m, 0.8); f.sp[1].run(f.rR, oR, m, 0.8); }
          if (f.rev) f.rev.run(f.rL, f.rR, oL, oR, m, f.sp ? 0.14 : 0.32);
        }
        f.rL.fill(0); f.rR.fill(0); f.dL.fill(0); f.dR.fill(0);
      }
      for (let k = 0; k < 5; k++) for (const q of this.eqs[k]) q.run(buf[k], m);
      this.master.run(buf, mono, m);
      if (this.warm > 0) { const w = Math.min(this.warm, m); this.warm -= w; for (let k = 0; k < 5; k++) { buf[k].copyWithin(0, w, m); } const got = m - w; for (let k = 0; k < 5; k++) out[k].set(buf[k].subarray(0, got), off + done); this.pos += m; done += got; continue; }
      for (let k = 0; k < 5; k++) out[k].set(m === B ? buf[k] : buf[k].subarray(0, m), off + done); this.pos += m; done += m;
    }
  }
}
