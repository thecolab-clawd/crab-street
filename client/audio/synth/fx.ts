// Shared effects: reverb, spring, delay, chorus, and the linked bus compressor + limiter.
import { Biquad, clamp, sat, sin1 } from './dsp.ts';

/** Feedback delay network, 8 lines, Hadamard mixed. One shared ring, unrolled: this is the busiest loop in the renderer. */
export class Reverb {
  private m: Float32Array; private mask: number; private w = 0; private len: Int32Array; private g: Float64Array; private lp = new Float64Array(8); private N: number;
  private ap: Float32Array[] = []; private ai = new Int32Array(4); private pre: Float32Array; private pi = 0; private damp: number;
  constructor(sr: number, decay = 1.8, size = 1, damp = 0.35, predelay = 0.018) {
    const len = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0683, 0.0797].map(b => Math.round(b * size * sr) | 1); let n = 1; while (n < len[7] + 2) n *= 2; this.N = n; this.mask = n - 1; this.m = new Float32Array(n * 8); this.len = Int32Array.from(len); this.g = Float64Array.from(len.map(l => Math.pow(10, -3 * l / sr / decay)));
    for (const t of [0.0047, 0.0036, 0.0127, 0.0093]) this.ap.push(new Float32Array(Math.round(t * sr) | 1)); this.pre = new Float32Array(Math.max(1, Math.round(predelay * sr))); this.damp = damp;
  }
  run(iL: Float32Array, iR: Float32Array, oL: Float32Array, oR: Float32Array, n: number, gain: number) {
    const { m, mask, N, len, g, lp, ap, ai, pre } = this, d = this.damp, h = 0.35355339, pn = pre.length; let pi = this.pi, w = this.w;
    const x_ = tmp; for (let s = 0; s < n; s++) { x_[s] = pre[pi]; pre[pi] = (iL[s] + iR[s]) * 0.5 + 1e-18; if (++pi >= pn) pi = 0; }
    for (let k = 0; k < 4; k++) { const b = ap[k], bn = b.length; let i = ai[k]; for (let s = 0; s < n; s++) { const y = b[i], u = x_[s] + y * 0.62; b[i] = u; x_[s] = y - u * 0.62; if (++i >= bn) i = 0; } ai[k] = i; }
    const l0 = len[0], l1 = len[1], l2 = len[2], l3 = len[3], l4 = len[4], l5 = len[5], l6 = len[6], l7 = len[7], N2 = 2 * N, N3 = 3 * N, N4 = 4 * N, N5 = 5 * N, N6 = 6 * N, N7 = 7 * N, g0 = g[0], g1 = g[1], g2 = g[2], g3 = g[3], g4 = g[4], g5 = g[5], g6 = g[6], g7 = g[7];
    let p0 = lp[0], p1 = lp[1], p2 = lp[2], p3 = lp[3], p4 = lp[4], p5 = lp[5], p6 = lp[6], p7 = lp[7];
    for (let s = 0; s < n; s++) {
      const x = x_[s]; let y = m[(w - l0) & mask]; p0 = y + (p0 - y) * d; y = m[N + ((w - l1) & mask)]; p1 = y + (p1 - y) * d; y = m[N2 + ((w - l2) & mask)]; p2 = y + (p2 - y) * d; y = m[N3 + ((w - l3) & mask)]; p3 = y + (p3 - y) * d;
      y = m[N4 + ((w - l4) & mask)]; p4 = y + (p4 - y) * d; y = m[N5 + ((w - l5) & mask)]; p5 = y + (p5 - y) * d; y = m[N6 + ((w - l6) & mask)]; p6 = y + (p6 - y) * d; y = m[N7 + ((w - l7) & mask)]; p7 = y + (p7 - y) * d;
      const v0 = p0 * g0, v1 = p1 * g1, v2 = p2 * g2, v3 = p3 * g3, v4 = p4 * g4, v5 = p5 * g5, v6 = p6 * g6, v7 = p7 * g7;
      const a0 = v0 + v1, a1 = v0 - v1, a2 = v2 + v3, a3 = v2 - v3, a4 = v4 + v5, a5 = v4 - v5, a6 = v6 + v7, a7 = v6 - v7, b0 = a0 + a2, b1 = a1 + a3, b2 = a0 - a2, b3 = a1 - a3, b4 = a4 + a6, b5 = a5 + a7, b6 = a4 - a6, b7 = a5 - a7;
      m[w] = (b0 + b4) * h + x; m[N + w] = (b1 + b5) * h - x; m[N2 + w] = (b2 + b6) * h + x; m[N3 + w] = (b3 + b7) * h - x; m[N4 + w] = (b0 - b4) * h + x; m[N5 + w] = (b1 - b5) * h + x; m[N6 + w] = (b2 - b6) * h - x; m[N7 + w] = (b3 - b7) * h - x; w = (w + 1) & mask;
      oL[s] += (v0 - v2 + v4 - v6) * gain; oR[s] += (v1 - v3 + v5 - v7) * gain;
    }
    lp[0] = p0; lp[1] = p1; lp[2] = p2; lp[3] = p3; lp[4] = p4; lp[5] = p5; lp[6] = p6; lp[7] = p7; this.pi = pi; this.w = w;
  }
}
const tmp = new Float64Array(256);

/** Spring tank: a chain of stretched all-passes smears transients into the chirp a real spring makes. */
export class Spring {
  private st: Float32Array[]; private si = 0; private dl: Float32Array; private di = 0; private lp = 0; private hp = 0; private fb = 0; private M = 22; private K: number;
  constructor(sr: number, private c = 0.62, delay = 0.047, private decay = 0.66) { this.K = Math.max(1, Math.round(sr / 11000)); this.st = Array.from({ length: this.M }, () => new Float32Array(this.K)); this.dl = new Float32Array(Math.round(delay * sr)); }
  run(x: Float32Array, out: Float32Array, n: number, gain: number) {
    const { st, dl, M, K, c, decay } = this; let { si, di, lp, hp, fb } = this;
    for (let s = 0; s < n; s++) {
      let v = x[s] + fb * decay + 1e-18;
      for (let k = 0; k < M; k++) { const b = st[k], z = b[si], u = v - c * z; b[si] = u; v = c * u + z; }
      if (++si >= K) si = 0;
      lp += (v - lp) * 0.42; hp += (lp - hp) * 0.02; const o = dl[di]; dl[di] = lp - hp; if (++di >= dl.length) di = 0; fb = -o; out[s] += o * gain;
    }
    this.si = si; this.di = di; this.lp = lp; this.hp = hp; this.fb = fb;
  }
}

/** Ping-pong tape echo: darker and more saturated on each repeat. */
export class Echo {
  private bL: Float32Array; private bR: Float32Array; private i = 0; private lL = 0; private lR = 0; private hL = 0; private hR = 0;
  constructor(samples: number, private fb = 0.45, private tone = 0.3, private cross = 0.9) { this.bL = new Float32Array(samples); this.bR = new Float32Array(samples); }
  run(iL: Float32Array, iR: Float32Array, oL: Float32Array, oR: Float32Array, n: number, gain: number) {
    const { bL, bR, fb, tone, cross } = this; let { i, lL, lR, hL, hR } = this;
    for (let s = 0; s < n; s++) {
      const a = bL[i], b = bR[i]; oL[s] += a * gain; oR[s] += b * gain;
      lL += (a - lL) * tone; lR += (b - lR) * tone; hL += (lL - hL) * 0.03; hR += (lR - hR) * 0.03;
      const m = (iL[s] + iR[s]) * 0.5; // the first repeat lands left, then they cross
      bL[i] = sat(m * cross + iL[s] * (1 - cross) + (lR - hR) * fb); bR[i] = sat(iR[s] * (1 - cross) + (lL - hL) * (fb + cross * (1 - fb) * 0.6)); if (++i >= bL.length) i = 0;
    }
    this.i = i; this.lL = lL; this.lR = lR; this.hL = hL; this.hR = hR;
  }
}

export class Chorus {
  private bL: Float32Array; private bR: Float32Array; private i = 0;
  constructor(private sr: number, private rate: number, private depth = 0.0025, private mix = 0.5) { this.bL = new Float32Array(2048); this.bR = new Float32Array(2048); }
  run(L: Float32Array, R: Float32Array, n: number, pos: number) {
    const { bL, bR, sr } = this, base = 0.009 * sr, dp = this.depth * sr, m = this.mix; let i = this.i; const p0 = pos / sr * this.rate, p1 = (pos + n) / sr * this.rate;
    let dL = base + dp * sin1(p0), dR = base + dp * sin1(p0 + 0.27); const sL = (base + dp * sin1(p1) - dL) / n, sR = (base + dp * sin1(p1 + 0.27) - dR) / n;
    for (let s = 0; s < n; s++) {
      bL[i] = L[s]; bR[i] = R[s]; dL += sL; dR += sR;
      let r = i - dL + 2048, k = r | 0; const a = bL[k & 2047]; const l = a + (bL[(k + 1) & 2047] - a) * (r - k);
      r = i - dR + 2048; k = r | 0; const b = bR[k & 2047], q = b + (bR[(k + 1) & 2047] - b) * (r - k);
      L[s] = L[s] * (1 - m * 0.4) + l * m; R[s] = R[s] * (1 - m * 0.4) + q * m; i = (i + 1) & 2047;
    }
    this.i = i;
  }
}

/** One gain curve computed from the sum and applied to every stem, so stems add up to exactly the mastered mix. */
export class Master {
  private env = 0; private lim = 1; private look: number; private bufs: Float32Array[]; private i = 0; private peaks: Float32Array; private wantBuf: Float32Array; hold = 0; private cg = 1; private pk = new Float32Array(256); private side = [new Biquad(), new Biquad()]; private kL = new Float32Array(256); private kR = new Float32Array(256);
  constructor(private sr: number, chans: number, private o: { gain: number; thresh: number; ratio: number; ceil: number }) { this.look = Math.round(0.003 * sr); this.bufs = Array.from({ length: chans }, () => new Float32Array(this.look)); this.peaks = new Float32Array(this.look); this.wantBuf = new Float32Array(this.look); this.wantBuf.fill(1); for (const b of this.side) b.set('hp', 110, 0, 0.6, sr); }
  get latency() { return this.look; }
  /** `mono` marks channels that feed both sides. */
  run(ch: Float32Array[], mono: boolean[], n: number) {
    const { sr, look, bufs, o, kL, kR } = this, at = 1 - Math.exp(-1 / (0.012 * sr)), rl = 1 - Math.exp(-1 / (0.16 * sr)), relL = 1 - Math.exp(-1 / (0.06 * sr)), attL = 1 - Math.exp(-5 / look);
    kL.fill(0, 0, n); kR.fill(0, 0, n); let r = false;
    for (let c = 0; c < ch.length; c++) { const x = ch[c]; if (mono[c]) for (let s = 0; s < n; s++) { kL[s] += x[s]; kR[s] += x[s]; } else { const k = r ? kR : kL; for (let s = 0; s < n; s++) k[s] += x[s]; r = !r; } }
    const pk = this.pk; for (let s = 0; s < n; s++) pk[s] = Math.max(Math.abs(kL[s]), Math.abs(kR[s]));
    this.side[0].run(kL, n); this.side[1].run(kR, n); // the kick should not pump the compressor; that is the sidechain's job
    let { env, lim, i, cg } = this; const th = o.thresh, ex = 1 / o.ratio - 1;
    for (let s = 0; s < n; s++) {
      const p = (kL[s] * kL[s] + kR[s] * kR[s]) * 0.5 * o.gain * o.gain; env += (p - env) * (p > env ? at : rl);
      if ((s & 7) === 0) { const lv = Math.sqrt(env), t = (lv > th ? Math.pow(lv / th, ex) : 1) * o.gain; cg += (t - cg) * 0.5; } const peak = pk[s] * cg, want = peak > o.ceil ? o.ceil / peak : 1;
      // Smallest gain needed in the look-ahead window, approximated by holding the minimum for its length.
      if (want <= this.wantBuf[0]) { this.wantBuf[0] = want; this.hold = look; } else if (--this.hold <= 0) this.wantBuf[0] = want;
      const w = this.wantBuf[0]; lim += (w - lim) * (w < lim ? attL : relL);
      const gOld = this.peaks[i]; this.peaks[i] = cg; const gg = gOld * lim;
      for (let c = 0; c < ch.length; c++) { const b = bufs[c], v = b[i]; b[i] = ch[c][s]; ch[c][s] = clamp(v * gg, -1, 1); }
      if (++i >= look) i = 0;
    }
    this.env = env; this.cg = cg; this.lim = lim; this.i = i;
  }
}
