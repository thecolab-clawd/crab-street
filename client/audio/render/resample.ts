// 2/3-rate storage for phones: 16-bit at 32 kHz in, float at 48 kHz out.
const T = 20, H: Float32Array[] = [];
for (let p = 0; p < 3; p++) { const h = new Float32Array(T); let s = 0; for (let k = 0; k < T; k++) { const u = (k - T / 2 + 1) - p * 2 / 3 % 1, x = u * 0.95, w = 0.5 + 0.5 * Math.cos(Math.PI * Math.max(-1, Math.min(1, u / (T / 2)))); h[k] = (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w; s += h[k]; } for (let k = 0; k < T; k++) h[k] /= s; H.push(h); }
/** `prev` supplies the filter's history so consecutive bars join without a seam. Adds T/2 samples of latency at the low rate. */
export function up32(x: Int16Array | null, prev: Int16Array | null, n: number): Float32Array {
  const out = new Float32Array(n / 2 * 3), b = new Float32Array(n + T); if (prev) for (let i = 0; i < T; i++) b[i] = prev[prev.length - T + i] / 32767; if (x) for (let i = 0; i < n; i++) b[T + i] = x[i] / 32767;
  for (let o = 0; o < out.length; o++) { const q = o * 2, i = (q / 3) | 0, h = H[o % 3 === 0 ? 0 : o % 3 === 1 ? 1 : 2], a = i + 1; let s = 0; for (let k = 0; k < T; k++) s += b[a + k] * h[k]; out[o] = s; }
  return out;
}
