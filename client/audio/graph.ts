// The mixing desk: buses, music filter, duckers, limiter. Values are set with short glides so nothing zips or clicks.
import { db } from './synth/dsp.ts';
import type { Settings } from '../../shared/types.ts';
const vol = (v: number) => Math.pow(Math.max(0, Math.min(1, v)), 1.5);
export class Graph {
  readonly music: GainNode; readonly sfx: GainNode; readonly crowd: GainNode; readonly amb: GainNode; readonly ui: GainNode; readonly direct: GainNode; readonly out: AudioNode;
  readonly lp: BiquadFilterNode; readonly hp: BiquadFilterNode; private duckG: GainNode; private modeG: GainNode; private mv: GainNode; private sv: GainNode; private av: GainNode; private cv: GainNode; private uv: GainNode; private mst: GainNode; private bedDuck: GainNode; private duckUntil = 0; private duckDepth = 1;
  constructor(readonly ctx: BaseAudioContext) {
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; }, f = (type: BiquadFilterType, fr: number, q = 0.7, gain = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = fr; n.Q.value = q; n.gain.value = gain; return n; };
    this.music = g(); this.direct = g(); this.lp = f('lowpass', 20000, 0.5); this.hp = f('highpass', 10, 0.5); this.modeG = g(); this.duckG = g(); this.mv = g(); this.mst = g(0.9);
    // Stings bypass the mode filter but not the player's volume.
    this.music.connect(this.hp).connect(this.lp).connect(this.modeG).connect(this.duckG).connect(this.mv).connect(this.mst); this.direct.connect(this.mv);
    this.sfx = g(); this.sv = g(); this.sfx.connect(this.sv).connect(this.mst); this.bedDuck = g(); this.amb = g(); this.av = g(); this.amb.connect(this.bedDuck); this.bedDuck.connect(this.av).connect(this.mst); this.crowd = g(); this.cv = g(); this.crowd.connect(this.cv).connect(this.mst); this.ui = g(); this.uv = g(); this.ui.connect(this.uv).connect(this.mst);
    // The built-in compressor adds make-up gain by formula; undo it, then a curve that cannot exceed 0.97 catches what its attack lets through.
    const c = ctx.createDynamicsCompressor(); c.threshold.value = -5; c.knee.value = 0; c.ratio.value = 20; c.attack.value = 0.002; c.release.value = 0.12; const post = g(db(-0.6 * (5 - 5 / 20)) * 0.5), sh = ctx.createWaveShaper(), N = 4097, k = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * 2, a = Math.abs(x); k[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22)); } sh.curve = k; this.mst.connect(c).connect(post).connect(sh); this.out = sh;
  }
  private to(p: AudioParam, v: number, tau = 0.05, at = this.ctx.currentTime) { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, tau); }
  volumes(s: Settings) { this.to(this.mst.gain, vol(s.master) * 0.9); this.to(this.mv.gain, vol(s.music)); this.to(this.sv.gain, vol(s.sfx)); this.to(this.av.gain, vol(s.sfx)); this.to(this.cv.gain, vol(s.crowd)); this.to(this.uv.gain, vol(s.ui)); }
  /** Pause and replay push the band into the next room. */
  mode(m: 'play' | 'paused' | 'replay') { const [f, g] = m === 'paused' ? [420, 0.55] : m === 'replay' ? [1100, 0.8] : [20000, 1]; this.to(this.lp.frequency, f, m === 'play' ? 0.12 : 0.18); this.to(this.modeG.gain, g, 0.15); this.to(this.sv.gain, this.sv.gain.value, 0.05); }
  /** Dip the music. A bigger dip already in progress wins. */
  duck(depthDb: number, hold: number, rel = 0.25) { const t = this.ctx.currentTime, g = db(-depthDb); if (t < this.duckUntil && g > this.duckDepth) return; this.duckUntil = t + hold; this.duckDepth = g; const p = this.duckG.gain; p.cancelScheduledValues(t); p.setTargetAtTime(g, t, 0.012); p.setTargetAtTime(1, t + hold, rel); }
  duckBeds(depthDb: number, hold: number) { const t = this.ctx.currentTime, p = this.bedDuck.gain; p.cancelScheduledValues(t); p.setTargetAtTime(db(-depthDb), t, 0.03); p.setTargetAtTime(1, t + hold, 0.6); }
  /** Thin the band out while a FULL SEND winds up, then drop everything back on the beat. */
  sweep(up: boolean, at = this.ctx.currentTime) { const p = this.hp.frequency; p.cancelScheduledValues(at); if (up) p.setTargetAtTime(520, at, 0.28); else p.setTargetAtTime(10, at, 0.008); }
}
