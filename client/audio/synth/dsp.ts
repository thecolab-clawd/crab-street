// DSP primitives. Pure numbers in, numbers out: runs the same in a worker, in Node and in tests.
export const TAU = Math.PI * 2;
export const db = (d: number) => Math.pow(10, d / 20);
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

/** Seeded noise and choices: the same track must render the same way twice, or cached bars would not join. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed * 2654435761) >>> 0 || 1; }
  next(): number { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  bi(): number { return this.next() * 2 - 1; }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  gauss(): number { return (this.next() + this.next() + this.next() + this.next() - 2) * 0.87; }
  pick<T>(a: T[]): T { return a[(this.next() * a.length) | 0]; }
}

const SN = 4096;
const SINE = new Float32Array(SN + 1); for (let i = 0; i <= SN; i++) SINE[i] = Math.sin((i / SN) * TAU);
/** Sine by phase in cycles, from -16 up to half a million. */
export function sin1(p: number): number { p = (p + 16) * SN; const i = p | 0, k = i & 4095, a = SINE[k]; return a + (SINE[k + 1] - a) * (p - i); }

/** Zero-delay state variable filter: stable under fast modulation. */
export class SVF {
  g = 0; k = 1; a1 = 0; a2 = 0; a3 = 0; s1 = 0; s2 = 0;
  set(f: number, q: number, sr: number) { this.g = Math.tan(Math.PI * Math.min(f, sr * 0.47) / sr); this.k = 1 / q; this.a1 = 1 / (1 + this.g * (this.g + this.k)); this.a2 = this.g * this.a1; this.a3 = this.g * this.a2; }
  lp(x: number) { const v3 = x - this.s2, v1 = this.a1 * this.s1 + this.a2 * v3, v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3; this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2; return v2; }
  /** Unity gain at the centre frequency. */
  bp(x: number) { const v3 = x - this.s2, v1 = this.a1 * this.s1 + this.a2 * v3, v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3; this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2; return v1 * this.k; }
  hp(x: number) { const v3 = x - this.s2, v1 = this.a1 * this.s1 + this.a2 * v3, v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3; this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2; return x - this.k * v1 - v2; }
}

export type EqType = 'lp' | 'hp' | 'pk' | 'ls' | 'hs' | 'bp';
/** RBJ biquad, one channel, in-place on blocks. */
export class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0; z1 = 0; z2 = 0;
  constructor(type?: EqType, f = 1000, g = 0, q = 0.707, sr = 48000) { if (type) this.set(type, f, g, q, sr); }
  set(type: EqType, f: number, g: number, q: number, sr: number) {
    f = clamp(f, 5, sr * 0.47);
    const w = TAU * f / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, g / 40), sq = 2 * Math.sqrt(A) * al;
    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -1 - c; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else if (type === 'ls') { b0 = A * (A + 1 - (A - 1) * c + sq); b1 = 2 * A * (A - 1 - (A + 1) * c); b2 = A * (A + 1 - (A - 1) * c - sq); a0 = A + 1 + (A - 1) * c + sq; a1 = -2 * (A - 1 + (A + 1) * c); a2 = A + 1 + (A - 1) * c - sq; }
    else { b0 = A * (A + 1 + (A - 1) * c + sq); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - sq); a0 = A + 1 - (A - 1) * c + sq; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - sq; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  run(x: Float32Array, n = x.length) {
    const { b0, b1, b2, a1, a2 } = this; let z1 = this.z1, z2 = this.z2;
    for (let i = 0; i < n; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; x[i] = y; }
    this.z1 = Math.abs(z1) < 1e-15 ? 0 : z1; this.z2 = Math.abs(z2) < 1e-15 ? 0 : z2; // denormals would make silence the slowest thing we render
  }
}
/** Smooth saturation with unity small-signal gain; ~tanh, but cheaper. */
export function sat(x: number): number { if (x > 3) return 1; if (x < -3) return -1; const q = x * x; return x * (27 + q) / (27 + 9 * q); }
/** Band-limited step for saws and pulses. */
export function blep(t: number, dt: number): number { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }

export interface ToneOpts { t?: number; dur?: number; f: number; f1?: number; /** time constant of the slide, s */ slide?: number; a?: number; /** decay time constant, s */ d?: number; amp?: number; fm?: number; fmRatio?: number; fmD?: number; vib?: number; vibRate?: number; wave?: 'sin' | 'saw' | 'sq' | 'tri'; phase?: number; hold?: number; }
export interface NoiseOpts { t?: number; dur?: number; type?: 'lp' | 'hp' | 'bp'; f: number; f1?: number; slide?: number; q?: number; a?: number; d?: number; amp?: number; pink?: boolean; hold?: number; trem?: number; tremRate?: number; }

/** A one-shot being built up in layers. Everything percussive, and every sound effect, is made here. */
export class Shot {
  readonly x: Float32Array;
  constructor(readonly sr: number, secs: number, readonly rng: Rng) { this.x = new Float32Array(Math.ceil(secs * sr - 1e-6)); }
  private span(t: number, d: number, a: number, hold: number, dur?: number): [number, number] { const i0 = Math.max(0, Math.round(t * this.sr)); return [i0, Math.min(this.x.length, i0 + Math.ceil((dur ?? a + hold + d * 7) * this.sr))]; }
  tone(o: ToneOpts): this {
    const { t = 0, f, f1 = f, slide = 0.03, a = 0.0008, d = 0.1, amp = 1, fm = 0, fmRatio = 1, fmD = d, vib = 0, vibRate = 6, wave = 'sin', hold = 0 } = o, sr = this.sr, [i0, i1] = this.span(t, d, a, hold, o.dur);
    let p = o.phase ?? 0, pm = 0; const ks = Math.exp(-1 / (slide * sr)), kd = Math.exp(-1 / (d * sr)), kf = Math.exp(-1 / (fmD * sr)); let sl = f - f1, e = 1, fe = fm; const an = a * sr, hn = an + hold * sr;
    for (let i = i0; i < i1; i++) {
      const n = i - i0; let fr = f1 + sl; sl *= ks; if (vib) fr *= 1 + vib * sin1(n / sr * vibRate);
      const dt = fr / sr; p += dt; if (p >= 1) p -= 1; let v: number;
      if (fe > 1e-4) { pm += dt * fmRatio; v = sin1(p + fe * sin1(pm) / TAU); fe *= kf; }
      else if (wave === 'sin') v = sin1(p); else if (wave === 'saw') v = 2 * p - 1 - blep(p, dt);
      else if (wave === 'tri') v = 1 - 4 * Math.abs(p - 0.5);
      else { let p2 = p + 0.5; if (p2 >= 1) p2 -= 1; v = (p < 0.5 ? 1 : -1) + blep(p, dt) - blep(p2, dt); }
      if (n >= hn) e *= kd;
      this.x[i] += v * amp * e * (n < an ? n / an : 1);
    }
    return this;
  }
  noise(o: NoiseOpts): this {
    const { t = 0, type = 'bp', f, f1 = f, slide = 0.05, q = 0.8, a = 0.0005, d = 0.05, amp = 1, pink = false, hold = 0, trem = 0, tremRate = 20 } = o, sr = this.sr, [i0, i1] = this.span(t, d, a, hold, o.dur);
    const flt = new SVF(); const ks = Math.exp(-16 / (slide * sr)), kd = Math.exp(-1 / (d * sr)); let sl = f - f1, e = 1, b0 = 0, b1 = 0; const an = a * sr, hn = an + hold * sr; flt.set(f, q, sr);
    for (let i = i0; i < i1; i++) {
      const n = i - i0; if (sl && (n & 15) === 0) { flt.set(Math.max(20, f1 + sl), q, sr); sl *= ks; }
      let v = this.rng.bi(); if (pink) { b0 = 0.99 * b0 + v * 0.1; b1 = 0.9 * b1 + v * 0.25; v = (b0 + b1 + v * 0.12) * 1.4; }
      v = type === 'bp' ? flt.bp(v) : type === 'lp' ? flt.lp(v) : flt.hp(v); if (n >= hn) e *= kd;
      if (trem) v *= 1 - trem * (0.5 + 0.5 * sin1(n / sr * tremRate));
      this.x[i] += v * amp * e * (n < an ? n / an : 1);
    }
    return this;
  }
  /** Struck object: decaying partials [freq, amp, decay s]. */
  modal(modes: number[][], o: { t?: number; amp?: number; spread?: number; a?: number } = {}): this {
    const { t = 0, amp = 1, spread = 0, a = 0.0004 } = o;
    for (const [f, g, d] of modes) if (f < this.sr * 0.45) this.tone({ t, f: f * (1 + spread * this.rng.bi()), d, amp: amp * g, a, phase: this.rng.next() * 0.1 });
    return this;
  }
  /** Scatter of tiny ticks: gravel, crumbs, chain links. */
  grains(o: { t?: number; dur: number; rate: number; f: number; fr?: number; q?: number; d?: number; amp?: number; fall?: number }): this {
    const { t = 0, dur, rate, f, fr = 0.4, q = 3, d = 0.004, amp = 1, fall = 0 } = o; let u = 0;
    while ((u += -Math.log(1 - this.rng.next() * 0.999) / rate) < dur) this.noise({ t: t + u, f: f * Math.exp(fr * this.rng.gauss()), q, d: d * this.rng.range(0.5, 1.5), amp: amp * this.rng.range(0.25, 1) * (fall ? Math.exp(-u / fall) : 1) });
    return this;
  }
  eq(type: EqType, f: number, g = 0, q = 0.707): this { new Biquad(type, f, g, q, this.sr).run(this.x); return this; }
  drive(k: number): this { const x = this.x, m = 1 / sat(k); for (let i = 0; i < x.length; i++) x[i] = sat(x[i] * k) * m; return this; }
  mul(fn: (t: number) => number): this { const x = this.x; for (let i = 0; i < x.length; i++) x[i] *= fn(i / this.sr); return this; }
  add(o: Shot | Float32Array, g = 1, t = 0): this { const y = o instanceof Shot ? o.x : o, i0 = Math.round(t * this.sr), n = Math.min(y.length, this.x.length - i0); for (let i = 0; i < n; i++) this.x[i + i0] += y[i] * g; return this; }
  /** Short dense room by velvet-noise taps, so dry synthesis sits in a place. */
  room(mix = 0.2, secs = 0.25, lp = 5000): this {
    const src = this.x.slice(), wet = new Float32Array(this.x.length), taps = Math.round(secs * 260);
    for (let k = 0; k < taps; k++) { const u = 0.004 + (k + this.rng.next()) / taps * secs, g = (this.rng.next() < 0.5 ? -1 : 1) * Math.exp(-3.5 * u / secs), o = Math.round(u * this.sr); for (let i = o; i < wet.length; i++) wet[i] += src[i - o] * g; }
    new Biquad('lp', lp, 0, 0.6, this.sr).run(wet); new Biquad('hp', 180, 0, 0.7, this.sr).run(wet); const g = mix / Math.sqrt(taps / 8); for (let i = 0; i < wet.length; i++) this.x[i] += wet[i] * g; return this;
  }
  /** Set the peak, remove DC, and fade the last few ms so nothing ends on a step. */
  done(peak = 0.9, fade = 0.008): Float32Array {
    new Biquad('hp', 22, 0, 0.7, this.sr).run(this.x); const x = this.x; let m = 1e-9; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; }
    const g = peak / m, n = Math.min(x.length, Math.round(fade * this.sr)); for (let i = 0; i < x.length; i++) x[i] *= g; for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x;
  }
}
