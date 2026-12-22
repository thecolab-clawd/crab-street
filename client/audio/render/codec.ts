// One byte a sample for the music cache: closed-loop prediction with a scale per 64 samples. Noise sits about 60 dB under the music it hides in.
const N = 64, P = 0.92;
export interface Packed { d: Int8Array; k: Float32Array; }
export function pack(x: Float32Array, silent = 1.5e-4): Packed | null {
  let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } if (m < silent) return null;
  const d = new Int8Array(x.length), k = new Float32Array(Math.ceil(x.length / N)); let y = 0;
  for (let b = 0, i = 0; b < k.length; b++) { const e = Math.min(x.length, i + N); let p = 1e-6, q = y; for (let j = i; j < e; j++) { const v = Math.abs(x[j] - P * q); if (v > p) p = v; q = x[j]; } const s = (k[b] = p * 1.03 / 127); for (; i < e; i++) { let v = Math.round((x[i] - P * y) / s); v = v > 127 ? 127 : v < -127 ? -127 : v; d[i] = v; y = P * y + v * s; } }
  return { d, k };
}
export function unpack(p: Packed): Float32Array { const { d, k } = p, x = new Float32Array(d.length); let y = 0; for (let b = 0, i = 0; b < k.length; b++) { const s = k[b], e = Math.min(d.length, i + N); for (; i < e; i++) x[i] = y = P * y + d[i] * s; } return x; }
export const size = (p: Packed) => p.d.byteLength + p.k.byteLength;
