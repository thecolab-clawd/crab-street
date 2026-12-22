// Melodic voices. Each renders blocks additively into a stereo pair and says when it has finished.
import { Biquad, Rng, SVF, blep, mtof, sat, sin1 } from './dsp.ts';

export interface NoteEv { midi: number; vel: number; /** seconds */ dur: number; from?: number; pan?: number; seed: number; }
export interface Voice { /** Add n samples from offset `at`. False = done. */ render(L: Float32Array, R: Float32Array, at: number, n: number): boolean; }
/** `mono` instruments write the same thing to both sides, so their channel is processed once. */
export type Instrument = ((n: NoteEv, sr: number) => Voice) & { mono?: boolean };
const inst = (mono: boolean, f: (n: NoteEv, sr: number) => Voice): Instrument => Object.assign(f, { mono });

const CR = 16; // envelopes and filters move every 16 samples, with gains interpolated between
class Adsr {
  v = 0; private stage = 0; private ka: number; private kd: number; private kr: number;
  constructor(a: number, d: number, private s: number, r: number, private off: number, private sr: number) { const k = (t: number) => 1 - Math.exp(-CR / (Math.max(t, 0.0004) * sr)); this.ka = k(a * 0.45); this.kd = k(d); this.kr = k(r); }
  private t = 0;
  step(): number {
    this.t += CR; if (this.t >= this.off) this.stage = 2;
    if (this.stage === 0) { this.v += (1.12 - this.v) * this.ka; if (this.v >= 1) { this.v = 1; this.stage = 1; } } else if (this.stage === 1) this.v += (this.s - this.v) * this.kd; else this.v -= this.v * this.kr;
    return this.v;
  }
  get done() { return (this.stage === 2 && this.v < 0.0006) || (this.stage === 1 && this.s === 0 && this.v < 0.0006); }
}

export interface VAPatch {
  wave: 'saw' | 'pulse' | 'tri' | 'sin'; pw?: number; pwm?: number; uni?: number; det?: number; spread?: number; oct?: number; /** second oscillator an interval away */ add?: number; addLvl?: number;
  sub?: number; subOct?: number; noise?: number; a?: number; d?: number; s?: number; r?: number;
  fc: number; env?: number; fa?: number; fd?: number; fs?: number; fr?: number; res?: number; track?: number; velF?: number; pole4?: boolean; mode?: 'lp' | 'bp' | 'hp';
  drive?: number; glide?: number; vib?: number; vibRate?: number; vibDelay?: number; scoop?: number; scoopT?: number; wob?: number; wobRate?: number; gain?: number; velA?: number;
}
class VA implements Voice {
  private ph: Float64Array; private rat: Float64Array; private gl: Float32Array; private gr: Float32Array; private f = [new SVF(), new SVF(), new SVF(), new SVF()];
  private amp: Adsr; private fil: Adsr; private t = 0; private left = 0; private g = 0; private dg = 0; private inc = 0; private sp = 0; private midi: number; private rng: Rng; private stereo: boolean; private N: number; private base: number; private pw = 0.5; private vol: number;
  constructor(private p: VAPatch, private n: NoteEv, private sr: number) {
    const U = p.uni ?? 1, N = (this.N = U + (p.add !== undefined ? 1 : 0)); this.rng = new Rng(n.seed); this.ph = new Float64Array(N); this.rat = new Float64Array(N); this.gl = new Float32Array(N); this.gr = new Float32Array(N);
    const sp = p.spread ?? 0; this.stereo = sp > 0 && U > 1; const nrm = 1 / Math.sqrt(U);
    for (let i = 0; i < N; i++) {
      this.ph[i] = p.wave === 'sin' ? 0 : this.rng.next(); const u = U > 1 && i < U ? (i / (U - 1)) * 2 - 1 : 0; this.rat[i] = Math.pow(2, (u * (p.det ?? 0) + this.rng.bi() * (U > 1 ? 1.5 : 0)) / 1200 + (i >= U ? p.add! / 12 : 0));
      const pan = u * sp * (i % 2 ? -1 : 1), lv = nrm * (i >= U ? (p.addLvl ?? 0.5) : 1); this.gl[i] = lv * Math.sqrt(0.5 * (1 - pan)) * 1.414; this.gr[i] = lv * Math.sqrt(0.5 * (1 + pan)) * 1.414;
    }
    const off = n.dur * sr; this.amp = new Adsr(p.a ?? 0.003, p.d ?? 0.2, p.s ?? 0.7, p.r ?? 0.08, off, sr); this.fil = new Adsr(p.fa ?? 0.002, p.fd ?? 0.15, p.fs ?? 0.3, p.fr ?? p.r ?? 0.1, off, sr);
    this.midi = n.midi + (p.oct ?? 0) * 12; this.base = p.fc * Math.pow(2, (p.track ?? 0.4) * (this.midi - 60) / 12 + (p.velF ?? 1) * (n.vel - 0.8)); this.vol = (p.gain ?? 1) * Math.pow(n.vel, p.velA ?? 1.2);
  }
  private ctl() {
    const { p, n, sr } = this, t = this.t / sr; let m = this.midi;
    if (n.from !== undefined && p.glide) m += (n.from - n.midi) * Math.exp(-t / p.glide); if (p.scoop) m += p.scoop / 100 * Math.exp(-t / (p.scoopT ?? 0.03));
    if (p.vib) { const u = Math.max(0, t - (p.vibDelay ?? 0.2)); m += p.vib / 100 * Math.min(1, u * 4) * sin1(u * (p.vibRate ?? 5.5)); }
    this.inc = mtof(m) / sr; const e = this.fil.step(); let c = this.base * Math.pow(2, (p.env ?? 0) * e); if (p.wob) c *= Math.pow(2, p.wob * sin1(t * p.wobRate! - 0.25)); c = Math.max(30, Math.min(c, sr * 0.45));
    const q = p.res ?? 0.8; this.f[0].set(c, p.pole4 ? 0.6 : q, sr); if (p.pole4) this.f[1].set(c, q, sr); if (this.stereo) { this.f[2].set(c, p.pole4 ? 0.6 : q, sr); if (p.pole4) this.f[3].set(c, q, sr); }
    this.pw = (p.pw ?? 0.5) + (p.pwm ?? 0) * sin1(t * 0.7 + n.seed % 61 / 7); const g = this.amp.step() * this.vol; this.dg = (g - this.g) / CR; this.t += CR; this.left = CR;
  }
  render(L: Float32Array, R: Float32Array, at: number, len: number): boolean {
    const { p, ph, rat, gl, gr, N, f, stereo } = this, wv = p.wave === 'saw' ? 0 : p.wave === 'pulse' ? 1 : p.wave === 'tri' ? 2 : 3, sub = p.sub ?? 0, noise = p.noise ?? 0, drive = p.drive ?? 0, p4 = !!p.pole4, md = p.mode === 'bp' ? 1 : p.mode === 'hp' ? 2 : 0, sm = Math.pow(2, -(p.subOct ?? 1)), di = drive ? 1 / sat(drive) : 1, pan = this.n.pan ?? 0, pl = 1 - Math.max(0, pan), pr = 1 + Math.min(0, pan);
    let i = at; const end = at + len;
    while (i < end) {
      if (this.left === 0) { if (this.amp.done) return false; this.ctl(); }
      const m = Math.min(end - i, this.left); this.left -= m; let g = this.g; const dg = this.dg, inc = this.inc, pw = this.pw, f0 = f[0], f1 = f[1], f2 = f[2], f3 = f[3];
      for (let e = i + m; i < e; i++) {
        let a = 0, b = 0;
        if (wv === 0) for (let k = 0; k < N; k++) { const dt = inc * rat[k]; let q = ph[k] + dt; if (q >= 1) q -= 1; ph[k] = q; let v = 2 * q - 1; if (q < dt) { const t = q / dt; v -= t + t - t * t - 1; } else if (q > 1 - dt) { const t = (q - 1) / dt; v -= t * t + t + t + 1; } a += v * gl[k]; b += v * gr[k]; } // most voices are saws: keep that path tight
        else for (let k = 0; k < N; k++) {
          const dt = inc * rat[k]; let q = ph[k] + dt; if (q >= 1) q -= 1; ph[k] = q; let v: number;
          if (wv === 1) { let q2 = q + 1 - pw; if (q2 >= 1) q2 -= 1; v = (q < pw ? 1 : -1) + blep(q, dt) - blep(q2, dt) + 1 - 2 * pw; } else if (wv === 2) v = 1 - 4 * Math.abs(q - 0.5); else v = sin1(q);
          a += v * gl[k]; b += v * gr[k];
        }
        if (noise) { const v = this.rng.bi() * noise; a += v; b += v; }
        if (!stereo && drive) a = sat(a * drive) * di;
        a = md === 0 ? f0.lp(a) : md === 1 ? f0.bp(a) : f0.hp(a); if (p4) a = f1.lp(a);
        if (stereo) { b = md === 0 ? f2.lp(b) : md === 1 ? f2.bp(b) : f2.hp(b); if (p4) b = f3.lp(b); } else b = a;
        if (sub) { let q = this.sp + inc * sm; if (q >= 1) q -= 1; this.sp = q; const v = sin1(q) * sub; a += v; b += v; }
        g += dg; L[i] += a * g * pl; R[i] += b * g * pr;
      }
      this.g = g;
    }
    return true;
  }
}
export const va = (p: VAPatch): Instrument => inst(!(p.spread && (p.uni ?? 1) > 1), (n, sr) => new VA(p, n, sr));

/** Two FM pairs: electric pianos, bells, mallets, steel pan, slap bass. */
export interface FMPatch { r1: number; i1: number; i1d: number; d1: number; s1?: number; r2?: number; c2?: number; i2?: number; i2d?: number; d2?: number; l2?: number; a?: number; rel?: number; trem?: number; tremRate?: number; velI?: number; gain?: number; drive?: number; det?: number; hit?: number; oct?: number; }
class FM implements Voice {
  private pc = 0; private pm = 0; private qc = 0; private qm = 0; private t = 0; private e1 = 1; private e2 = 1; private j1: number; private j2: number; private rel = 1; private f: number; private rng: Rng; private hs = 0;
  constructor(private p: FMPatch, private n: NoteEv, private sr: number) { const m = n.midi + 12 * (p.oct ?? 0); this.f = mtof(m) / sr; const v = Math.pow(n.vel, p.velI ?? 1.5), hi = Math.pow(2, -Math.max(0, m - 60) / 24); this.j1 = p.i1 * v * hi; this.j2 = (p.i2 ?? 0) * v * hi; this.rng = new Rng(n.seed); this.pm = 0; }
  render(L: Float32Array, R: Float32Array, at: number, len: number): boolean {
    const { p, n, sr, f } = this, k = (t: number) => Math.exp(-1 / (t * sr)), long = Math.pow(2, -(n.midi - 60) / 30), kd1 = k(p.d1 * long), kd2 = k((p.d2 ?? 0.2) * long), kj1 = k(p.i1d), kj2 = k(p.i2d ?? 0.1), kr = k(p.rel ?? 0.06), off = n.dur * sr, an = Math.max(1, (p.a ?? 0.001) * sr), s1 = p.s1 ?? 0, l2 = p.l2 ?? 0, r2 = p.r2 ?? 1, c2 = p.c2 ?? 1, vol = (p.gain ?? 1) * Math.pow(n.vel, 1.1), tr = p.trem ?? 0, dv = p.drive ?? 0, det = 1 + (p.det ?? 0) / 1200 * 0.6931, pan = n.pan ?? 0, pl = 1 - Math.max(0, pan), pr = 1 + Math.min(0, pan), hit = p.hit ?? 0;
    let { pc, pm, qc, qm, t, e1, e2, j1, j2, rel } = this;
    const lfo = tr ? sin1(t / sr * (p.tremRate ?? 5)) * tr : 0, gl = pl * (1 + lfo), gr = pr * (1 - lfo);
    for (let i = at, e = at + len; i < e; i++, t++) {
      pc += f; pm += f * p.r1; let v = sin1(pc + j1 * sin1(pm) * 0.159) * (s1 + (1 - s1) * e1);
      if (l2) { qc += f * c2 * det; qm += f * r2 * det; v += sin1(qc + j2 * sin1(qm) * 0.159) * e2 * l2; }
      if (hit && t < 900) { this.hs += (this.rng.bi() - this.hs) * 0.35; v += this.hs * hit * (1 - t / 900) * (1 - t / 900); }
      e1 *= kd1; e2 *= kd2; j1 *= kj1; j2 *= kj2; if (t > off) rel *= kr; if (dv) v = sat(v * dv) / dv;
      v *= vol * rel * (t < an ? t / an : 1); L[i] += v * gl; R[i] += v * gr;
    }
    this.pc = pc % 1; this.pm = pm % 1; this.qc = qc % 1; this.qm = qm % 1; this.t = t; this.e1 = e1; this.e2 = e2; this.j1 = j1; this.j2 = j2; this.rel = rel; return rel * Math.max(s1, e1, e2 * l2) > 0.0005;
  }
}
export const fm = (p: FMPatch): Instrument => inst(!p.trem, (n, sr) => new FM(p, n, sr));

/** Karplus-Strong string with a body: skanks, clav, upright bass. */
export interface PluckPatch { bright: number; decay: number; rel?: number; pick?: number; gain?: number; body?: number; noise?: number; oct?: number; sub?: number; }
class Pluck implements Voice {
  private b: Float32Array; private i = 0; private y = 0; private ap = 0; private px = 0; private c: number; private fb: number; private t = 0; private rel = 1; private sp = 0; private inc: number; private dc = 0; private peak = 1;
  constructor(private p: PluckPatch, private n: NoteEv, private sr: number) {
    const f = mtof(n.midi + 12 * (p.oct ?? 0)), damp = 0.5 - 0.42 * Math.min(1, p.bright * (0.5 + 0.5 * n.vel)), w = 2 * Math.PI * f / sr, P = sr / f - Math.atan2(damp * Math.sin(w), 1 - damp * Math.cos(w)) / w, N = Math.max(2, Math.floor(P - 0.3)), fr = P - N; this.c = (1 - fr) / (1 + fr); // loop delay = buffer + damping filter + all-pass
    this.inc = f / sr; this.b = new Float32Array(N); this.damp = damp;
    const rng = new Rng(n.seed), x = this.b, pk = Math.max(1, Math.round((p.pick ?? 0.2) * N)); let z = 0; const lp = 0.15 + 0.85 * p.bright * n.vel; for (let i = 0; i < N; i++) { z += (rng.bi() - z) * lp; x[i] = z; }
    const src = x.slice(); let m = 1e-6, s = 0; for (let i = 0; i < N; i++) { x[i] = src[i] - src[(i + pk) % N]; s += x[i]; } s /= N; for (let i = 0; i < N; i++) { x[i] -= s; m = Math.max(m, Math.abs(x[i])); } for (let i = 0; i < N; i++) x[i] /= m;
    this.fb = Math.pow(10, -3 * N / sr / p.decay);
  }
  private damp: number;
  render(L: Float32Array, R: Float32Array, at: number, len: number): boolean {
    const { b, p, n, c, sr, damp } = this, N = b.length, off = n.dur * sr, kr = Math.exp(-1 / ((p.rel ?? 0.03) * sr)), g = (p.gain ?? 1) * Math.pow(n.vel, 1.1), pan = n.pan ?? 0, pl = (1 - Math.max(0, pan)) * g, pr = (1 + Math.min(0, pan)) * g, sub = p.sub ?? 0; let { i, y, ap, px, t, rel, dc } = this, pk = 0;
    for (let s = at, e = at + len; s < e; s++, t++) {
      const x = b[i]; y = x * (1 - damp) + y * damp; const o = c * y + px - c * ap; px = y; ap = o; b[i] = o * this.fb; if (++i >= N) i = 0; if (t > off) rel *= kr; dc += (o - dc) * 0.004;
      let v = o - dc; if (sub) { this.sp += this.inc; v += sin1(this.sp) * sub * Math.exp(-t / (sr * p.decay * 0.35)); } v *= rel; const av = v < 0 ? -v : v; if (av > pk) pk = av; if (t < 24) v *= t / 24; L[s] += v * pl; R[s] += v * pr;
    }
    this.i = i; this.y = y; this.ap = ap; this.px = px; this.t = t; this.rel = rel; this.dc = dc; this.peak = Math.max(pk, this.peak * 0.9); return this.peak > 0.0006;
  }
}
export const pluck = (p: PluckPatch): Instrument => inst(true, (n, sr) => new Pluck(p, n, sr));

/** Hammered string by decaying inharmonic partials; bright enough for house stabs, dark enough for dusty ones. */
export interface PianoPatch { bright: number; decay: number; rel?: number; gain?: number; parts?: number; }
class Piano implements Voice {
  private re: Float64Array; private im: Float64Array; private c: Float64Array; private s: Float64Array; private pan: Float32Array; private t = 0; private rel = 1; private N = 0; private rng: Rng; private z = 0; private lev = 1; private kmax: number;
  constructor(private p: PianoPatch, private n: NoteEv, private sr: number) {
    const f = mtof(n.midi), M = p.parts ?? 14, B = 0.0002 * Math.pow(2, (n.midi - 60) / 10); this.rng = new Rng(n.seed); this.re = new Float64Array(M * 2); this.im = new Float64Array(M * 2); this.c = new Float64Array(M * 2); this.s = new Float64Array(M * 2); this.pan = new Float32Array(M * 2);
    const br = p.bright * (0.45 + 0.75 * n.vel); let kmx = 0;
    for (let k = 1; k <= M; k++) { const fk = f * k * Math.sqrt(1 + B * k * k); if (fk > sr * 0.42) break; const a = Math.abs(Math.sin(k * Math.PI / 7.6)) * Math.pow(k, -0.7) * Math.exp(-(fk / 5200) / br); 
      for (let u = 0; u < (k < 6 ? 2 : 1); u++) { const j = this.N++, w = 2 * Math.PI * fk * (1 + (u ? 0.0007 : 0) * (k % 2 ? 1 : -1)) / sr, d = p.decay * Math.pow(2, -(n.midi - 60) / 22) / (1 + 0.22 * k) * (u ? 1.6 : 0.8), r = Math.exp(-1 / (d * sr)); kmx = Math.max(kmx, r); this.c[j] = Math.cos(w) * r; this.s[j] = Math.sin(w) * r; this.re[j] = 0; this.im[j] = a * (k < 6 ? 0.55 : 0.9); this.pan[j] = (k % 2 ? 0.25 : -0.25) * (u ? 1 : -1); } }
    this.kmax = kmx;
  }
  render(L: Float32Array, R: Float32Array, at: number, len: number): boolean {
    const { re, im, c, s, N, n, p, sr, pan } = this, g = (p.gain ?? 1) * Math.pow(n.vel, 1.15), off = n.dur * sr, kr = Math.exp(-1 / ((p.rel ?? 0.07) * sr)), np = n.pan ?? 0, pl = 1 - Math.max(0, np), pr = 1 + Math.min(0, np); let { t, rel, z } = this;
    for (let i = at, e = at + len; i < e; i++, t++) {
      let a = 0, b = 0; for (let j = 0; j < N; j++) { const x = re[j], y = im[j]; const nx = x * c[j] - y * s[j]; im[j] = x * s[j] + y * c[j]; re[j] = nx; a += nx * (1 - pan[j]); b += nx * (1 + pan[j]); }
      if (t < 1400) { z += (this.rng.bi() - z) * 0.12; const k = z * 0.5 * (1 - t / 1400) ** 3; a += k; b += k; }
      if (t > off) rel *= kr; const q = g * rel * (t < 20 ? t / 20 : 1); L[i] += a * q * pl; R[i] += b * q * pr;
    }
    this.t = t; this.rel = rel; this.z = z; this.lev *= Math.pow(this.kmax, len); return rel * this.lev > 0.0006;
  }
}
export const piano = (p: PianoPatch): Instrument => inst(false, (n, sr) => new Piano(p, n, sr));

/** Drawbar organ from one additive cycle, with key click. */
const waves = new Map<string, Float32Array>();
export interface OrganPatch { bars: number[]; click?: number; a?: number; rel?: number; perc?: number; vib?: number; gain?: number; oct?: number; }
class Organ implements Voice {
  private w: Float32Array; private p1 = 0; private p2 = 0; private e = 0; private t = 0; private pc = 1; private rng: Rng; private z = 0;
  constructor(private p: OrganPatch, private n: NoteEv, private sr: number) {
    const key = p.bars.join(); let w = waves.get(key); if (!w) { w = new Float32Array(2049); const H = [1, 3, 2, 4, 6, 8, 10, 12, 16]; for (let i = 0; i <= 2048; i++) for (let k = 0; k < p.bars.length; k++) w[i] += p.bars[k] / 8 * Math.sin(2 * Math.PI * H[k] * i / 2048 + k); waves.set(key, w); } this.w = w; this.rng = new Rng(n.seed); this.p1 = this.rng.next();
  }
  render(L: Float32Array, R: Float32Array, at: number, len: number): boolean {
    const { w, p, n, sr } = this, f = mtof(n.midi - 12 + 12 * (p.oct ?? 0)) / sr * 2048, ka = 1 - Math.exp(-1 / ((p.a ?? 0.002) * sr)), kr = 1 - Math.exp(-1 / ((p.rel ?? 0.02) * sr)), off = n.dur * sr, g = (p.gain ?? 1) * 0.5 * (0.6 + 0.4 * n.vel), pan = n.pan ?? 0, pl = g * (1 - Math.max(0, pan)), pr = g * (1 + Math.min(0, pan)), pv = p.perc ?? 0, kp = Math.exp(-1 / (0.09 * sr)), click = p.click ?? 0, fv = f * (1 + (p.vib ?? 0.002) * sin1(this.t / sr * 6.3)); let { p1, p2, e, t, pc, z } = this;
    for (let i = at, end = at + len; i < end; i++, t++) {
      p1 += fv; if (p1 >= 2048) p1 -= 2048; const k = p1 | 0; let v = w[k] + (w[k + 1] - w[k]) * (p1 - k); if (pv) { p2 += f * 3 / 2048; v += sin1(p2) * pv * pc; pc *= kp; }
      e += t < off ? (1 - e) * ka : -e * kr; v *= e; if (click && t < 300) { z = this.rng.bi() - z * 0.3; v += z * click * (1 - t / 300); } L[i] += v * pl; R[i] += v * pr;
    }
    this.p1 = p1; this.p2 = p2 % 1; this.e = e; this.t = t; this.pc = pc; this.z = z; return t < off || e > 0.0005;
  }
}
export const organ = (p: OrganPatch): Instrument => inst(true, (n, sr) => new Organ(p, n, sr));

/** Formants, Hz: rounded averages used for chopped "ooh/ah" stabs and for the crowd. */
export const VOWELS: Record<string, number[]> = { a: [760, 1220, 2600, 3500], e: [500, 1850, 2550, 3500], i: [300, 2250, 3000, 3600], o: [470, 860, 2500, 3400], u: [330, 740, 2300, 3300], A: [650, 1050, 2450, 3400], E: [600, 1700, 2500, 3500], '@': [520, 1350, 2450, 3450] };
export interface VoxPatch { from: string; to: string; move?: number; breath?: number; a?: number; r?: number; uni?: number; det?: number; vib?: number; scoop?: number; gain?: number; size?: number; oct?: number; }
class Vox implements Voice {
  private f = Array.from({ length: 4 }, () => new SVF()); private ph: Float64Array; private rat: Float64Array; private env: Adsr; private left = 0; private g = 0; private dg = 0; private t = 0; private inc = 0; private rng: Rng; private tl = 0;
  constructor(private p: VoxPatch, private n: NoteEv, private sr: number) { const U = p.uni ?? 2; this.rng = new Rng(n.seed); this.ph = Float64Array.from({ length: U }, () => this.rng.next()); this.rat = Float64Array.from({ length: U }, (_, i) => Math.pow(2, (U > 1 ? (i / (U - 1) - 0.5) * 2 : 0) * (p.det ?? 9) / 1200)); this.env = new Adsr(p.a ?? 0.02, 0.3, 0.75, p.r ?? 0.06, n.dur * sr, sr); }
  render(L: Float32Array, R: Float32Array, at: number, len: number): boolean {
    const { p, n, sr, ph, rat, f } = this, U = ph.length, G = [1, 0.62, 0.3, 0.16], br = p.breath ?? 0.05, pan = n.pan ?? 0, pl = 1 - Math.max(0, pan), pr = 1 + Math.min(0, pan); let i = at; const end = at + len;
    while (i < end) {
      if (!this.left) { if (this.env.done) return false; const t = this.t / sr, m = n.midi + 12 * (p.oct ?? 0) + (p.scoop ?? 0) / 100 * Math.exp(-t / 0.05) + (n.from !== undefined ? (n.from - n.midi) * Math.exp(-t / 0.04) : 0) + (p.vib ?? 12) / 100 * Math.min(1, t * 3) * sin1(t * 5.4 + n.seed % 61 / 7); this.inc = mtof(m) / sr; const u = 1 - Math.exp(-t / (p.move ?? 0.08)), A = VOWELS[p.from], B = VOWELS[p.to], sz = p.size ?? 1; for (let k = 0; k < 4; k++) { const fk = (A[k] + (B[k] - A[k]) * u) * sz; f[k].set(fk, fk / [80, 100, 140, 200][k], sr); } const g = this.env.step() * (p.gain ?? 1) * n.vel; this.dg = (g - this.g) / CR; this.t += CR; this.left = CR; }
      const m = Math.min(this.left, end - i); this.left -= m; let g = this.g, tl = this.tl;
      for (let e = i + m; i < e; i++) { let x = 0; for (let k = 0; k < U; k++) { const dt = this.inc * rat[k]; let q = ph[k] + dt; if (q >= 1) q -= 1; ph[k] = q; x += 2 * q - 1 - blep(q, dt); } tl += (x / U - tl) * 0.25; x = tl + this.rng.bi() * br; const v = (f[0].bp(x) * G[0] + f[1].bp(x) * G[1] + f[2].bp(x) * G[2] + f[3].bp(x) * G[3]) * 2.2; g += this.dg; L[i] += v * g * pl; R[i] += v * g * pr; }
      this.g = g; this.tl = tl;
    }
    return true;
  }
}
export const vox = (p: VoxPatch): Instrument => inst(true, (n, sr) => new Vox(p, n, sr));
export { Biquad };
