// Measurements for the synthesised mixes. Used by the dev renderer and by the tests; never shipped.
import { Biquad } from '../synth/dsp.ts';
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, h = len >> 1; for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const x = re[i + h] * c - im[i + h] * s, y = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - x; im[i + h] = im[i] - y; re[i] += x; im[i] += y; } } }
}
/** ITU-R BS.1770 gated loudness. */
export function lufs(L: Float32Array, R: Float32Array, sr: number, gated = true): number {
  const k = (x: Float32Array) => { const y = x.slice(); new Biquad('hs', 1681.97, 4, 0.7072, sr).run(y); new Biquad('hp', 38.1, 0, 0.5, sr).run(y); return y; }, a = k(L), b = k(R), W = Math.round(0.4 * sr), H = Math.round(0.1 * sr), p: number[] = [];
  for (let i = 0; i + W <= a.length; i += H) { let s = 0; for (let j = i; j < i + W; j++) s += a[j] * a[j] + b[j] * b[j]; p.push(s / W); } if (!p.length) { let s = 0; for (let j = 0; j < a.length; j++) s += a[j] * a[j] + b[j] * b[j]; return -0.691 + 10 * Math.log10(s / a.length + 1e-12); }
  const L_ = (v: number) => -0.691 + 10 * Math.log10(v + 1e-12), m = (q: number[]) => q.reduce((x, y) => x + y, 0) / Math.max(1, q.length); if (!gated) return L_(m(p)); const g1 = p.filter(v => L_(v) > -70), t = L_(m(g1)) - 10; return L_(m(g1.filter(v => L_(v) > t)));
}
/** Peak after 4x windowed-sinc interpolation. */
export function truePeak(x: Float32Array): number {
  let m = 0; const T = 12, H: number[][] = []; for (let p = 0; p < 4; p++) { const h: number[] = []; for (let k = -T + 1; k <= T; k++) { const u = k - p / 4; h.push(u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u) * (0.5 + 0.5 * Math.cos(Math.PI * u / (T + 0.5)))); } H.push(h); }
  for (let i = T; i < x.length - T; i++) { const a = Math.abs(x[i]); if (a > m) m = a; if (a > m * 0.7) for (let p = 1; p < 4; p++) { let s = 0; const h = H[p]; for (let k = 0; k < 2 * T; k++) s += x[i + k - T + 1] * h[k]; s = Math.abs(s); if (s > m) m = s; } } return m;
}
export const BANDS = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
/** Typical octave-band balance of mastered dance/hip-hop releases, dB relative to the 63 Hz band (rounded, from published long-term averages). */
export const TARGET = [-7, 0, -1, -4.5, -6.5, -8.5, -10.5, -13, -16, -23];
export function octaves(L: Float32Array, R: Float32Array, sr: number, i0 = 0, i1 = L.length, hop = 8192): number[] {
  const N = 8192, e = new Float64Array(BANDS.length), re = new Float64Array(N), im = new Float64Array(N); let c = 0;
  for (let i = i0; i + N <= i1; i += hop) { for (let j = 0; j < N; j++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * j / N); re[j] = L[i + j] * w; im[j] = R[i + j] * w; } fft(re, im); c++; for (let k = 1; k < N / 2; k++) { const f = k * sr / N, b = Math.round(Math.log2(f / 1000)) + 5; if (b >= 0 && b < BANDS.length) e[b] += re[k] ** 2 + im[k] ** 2 + re[N - k] ** 2 + im[N - k] ** 2; } }
  return [...e].map(v => 10 * Math.log10(v / Math.max(1, c) / N / N * 2 + 1e-12));
}
export const rms = (x: Float32Array, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
export const dbf = (v: number) => 20 * Math.log10(v + 1e-9);
/** Energy kept when the low end is summed to mono, dB (0 = perfectly compatible). */
export function lowMono(L: Float32Array, R: Float32Array, sr: number): number { const a = L.slice(), b = R.slice(); for (const x of [a, b]) for (let i = 0; i < 2; i++) new Biquad('lp', 120, 0, 0.7, sr).run(x); const m = new Float32Array(a.length); for (let i = 0; i < m.length; i++) m[i] = (a[i] + b[i]) / 2; return dbf(rms(m)) - dbf(Math.sqrt((rms(a) ** 2 + rms(b) ** 2) / 2)); }
/** Onsets per second by spectral-flux-like energy rises in 10 ms frames. */
export function onsets(L: Float32Array, sr: number, a: number, b: number): number { const H = Math.round(0.01 * sr), y = L.slice(a, b); new Biquad('hp', 1500, 0, 0.7, sr).run(y); let p = 0, n = 0, hold = 0; for (let i = 0; i + H < y.length; i += H) { const e = rms(y, i, i + H); if (hold > 0) hold--; else if (e > p * 1.6 && e > 0.004) { n++; hold = 4; } p = p * 0.6 + e * 0.4; } return n / ((b - a) / sr); }
/** Sudden sample step versus local slope: large means a click. */
export function stepAt(x: Float32Array, y: Float32Array): number { const n = x.length, d = Math.abs(y[0] - (2 * x[n - 1] - x[n - 2])); let m = 1e-4; for (let i = 1; i < 400; i++) { m = Math.max(m, Math.abs(x[n - i] - 2 * x[n - i - 1] + x[n - i - 2]), Math.abs(y[i + 1] - 2 * y[i] + y[i - 1])); } return d / m; }
export function wav(ch: Float32Array[], sr: number): Uint8Array { const n = ch[0].length, C = ch.length, b = new ArrayBuffer(44 + n * C * 2), v = new DataView(b), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }; w(0, 'RIFF'); v.setUint32(4, 36 + n * C * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, C, true); v.setUint32(24, sr, true); v.setUint32(28, sr * C * 2, true); v.setUint16(32, C * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * C * 2, true); const o = new Int16Array(b, 44); for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) o[i * C + c] = Math.max(-32768, Math.min(32767, Math.round(ch[c][i] * 32767))); return new Uint8Array(b); }
/** Log-frequency spectrogram as an RGB raster, with optional section marks (seconds). */
export function spectro(x: Float32Array, sr: number, W = 1400, H = 420, marks: number[] = [], range = 80): Uint8Array {
  const N = 4096, re = new Float64Array(N), im = new Float64Array(N), px = new Uint8Array(W * H * 3), hop = (x.length - N) / W, f0 = 30, f1 = Math.min(20000, sr / 2 * 0.98);
  for (let c = 0; c < W; c++) { const i = Math.max(0, Math.round(c * hop)); for (let j = 0; j < N; j++) { re[j] = (x[i + j] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * j / N)); im[j] = 0; } fft(re, im);
    for (let r = 0; r < H; r++) { const a = f0 * Math.pow(f1 / f0, (H - 1 - r) / H), b = f0 * Math.pow(f1 / f0, (H - r) / H), k0 = Math.floor(a * N / sr), k1 = Math.max(k0 + 1, Math.ceil(b * N / sr)); let e = 0; for (let k = k0; k < k1; k++) e = Math.max(e, re[k] ** 2 + im[k] ** 2); const v = Math.max(0, Math.min(1, (10 * Math.log10(e / N / N * 16 + 1e-14) + 3 * Math.log2(Math.max(a, 100) / 1000) + range) / range)), o = (r * W + c) * 3; px[o] = 255 * Math.min(1, v * 1.9); px[o + 1] = 255 * Math.max(0, v * 1.7 - 0.6); px[o + 2] = 255 * Math.max(0, v < 0.4 ? v * 1.5 : 1.0 - v * 1.2 + (v > 0.85 ? (v - 0.85) * 6 : 0)); } }
  for (const m of marks) { const c = Math.round(m * sr / x.length * W); if (c > 0 && c < W) for (let r = 0; r < H; r += 3) px[(r * W + c) * 3] = px[(r * W + c) * 3 + 1] = px[(r * W + c) * 3 + 2] = 255; }
  return px;
}
