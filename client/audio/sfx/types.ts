import { Shot, type Rng } from '../synth/dsp.ts';
export interface SfxDef { /** variations */ n: number; /** loudest 100 ms, K-weighted dB: how loud it plays at full strength */ lvl: number; mk: (sr: number, r: Rng, i: number) => Float32Array | [Float32Array, Float32Array]; loop?: boolean; /** render at a lower rate: crowds and beds with nothing up top */ low?: boolean; }
export type SfxTable = Record<string, SfxDef>;
/** Make a buffer loop by folding its tail over its head with an equal-power fade. */
export function loopify(x: Float32Array, sr: number, fade = 0.4): Float32Array { const f = Math.round(fade * sr), n = x.length - f, y = x.slice(0, n); for (let i = 0; i < f; i++) { const u = i / f; y[i] = x[i] * Math.sin(u * Math.PI / 2) + x[n + i] * Math.cos(u * Math.PI / 2); } return y; }
export const shot = (sr: number, secs: number, r: Rng) => new Shot(sr, secs, r);
