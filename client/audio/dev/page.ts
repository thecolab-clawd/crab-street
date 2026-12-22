// Test page driven by dev/chrome.mjs: plays the real system in a real AudioContext and records its output.
import { audio } from '../index.ts';
import { makeSfx, SFX } from '../sfx/bank.ts';
import { Core } from '../render/core.ts';
import type { FromCore } from '../render/protocol.ts';
import { wav } from './analyse.ts';
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
interface Rec { L: Float32Array[]; R: Float32Array[]; node: AudioWorkletNode }
let rec: Rec | null = null;
const api = {
  audio, SFX: Object.keys(SFX),
  async record() { const d = audio.debug()!; const src = 'registerProcessor("tap",class extends AudioWorkletProcessor{process(i){const a=i[0];if(a.length)this.port.postMessage([a[0].slice(),(a[1]||a[0]).slice(),currentFrame]);return true}})'; await d.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); const node = new AudioWorkletNode(d.ctx, 'tap', { numberOfOutputs: 0 }); const r: Rec = { L: [], R: [], node }; rec = r; node.port.onmessage = e => { r.L.push(e.data[0]); r.R.push(e.data[1]); }; d.graph.out.connect(node); return d.ctx.currentTime; },
  stop() { const r = rec!, j = (a: Float32Array[]) => { const o = new Float32Array(a.length * 128); a.forEach((x, i) => o.set(x, i * 128)); return o; }; rec = null; r.node.disconnect(); return b64(wav([j(r.L), j(r.R)], audio.debug()!.ctx.sampleRate)); },
  /** Render through the same worker code path and hand back the cache reassembled. */
  async track(id: string, lite: boolean, rate = 48000) { const bars: (Float32Array | null)[][] = []; let info = { bars: 0, loopBar: 0 }, bytes = 0, ms = 0, done = 0; const core = new Core((m: FromCore) => { if (m.t === 'track') info = m; if (m.t === 'progress') { bytes = m.bytes; ms = m.ms; done = m.done; } if (m.t === 'bar') bars[m.bar] = m.ch; }); core.handle({ t: 'init', rate, lite }); core.handle({ t: 'track', gen: 1, id: id as 'menu', flat: true }); const t = performance.now(); while (core.step()); const wall = performance.now() - t; for (let b = 0; b <= info.bars; b++) core.handle({ t: 'bar', gen: 1, bar: b, prev: b - 1 }); const n = bars.flat().find(x => x)!.length, L = new Float32Array(n * info.bars), R = L.slice(); for (let b = 0; b < info.bars; b++) { const [l, r] = bars[b]; if (l) L.set(l, b * n); if (r) R.set(r, b * n); } return { wav: b64(wav([L, R], rate)), bytes, ms, wall, done }; },
  sfx(name: string) { const r = makeSfx(name, 0, 48000); return { wav: b64(wav(r.ch, r.sr)), sr: r.sr }; },
};
(globalThis as unknown as { A: typeof api }).A = api;
