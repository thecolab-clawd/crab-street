// Drum and percussion one-shots, synthesised once per track into round-robin sets, then played like samples.
import { Rng, Shot } from './dsp.ts';
export type Maker = (sr: number, r: Rng) => Float32Array;

export const kick = (o: { f?: number; top?: number; slide?: number; d?: number; click?: number; drive?: number; knock?: number } = {}): Maker => (sr, r) => {
  const { f = 48, top = 190, slide = 0.028, d = 0.16, click = 0.35, drive = 1.6, knock = 0.3 } = o, s = new Shot(sr, d * 4.2 + 0.05, r);
  s.tone({ f: top * r.range(0.97, 1.03), f1: f, slide, d, hold: d * 0.45, amp: 1, a: 0.001 }).tone({ f: top * 3, f1: 120, slide: 0.008, d: 0.018, amp: knock });
  if (click) s.noise({ type: 'bp', f: 3400, q: 0.7, d: 0.004, amp: click }).noise({ type: 'lp', f: 900, d: 0.012, amp: click * 0.7 });
  return s.drive(drive).eq('pk', 320, -4, 0.9).done(0.95, 0.03);
};
export const snare = (o: { f?: number; d?: number; bright?: number; noise?: number; tone?: number; room?: number; drive?: number; snap?: number } = {}): Maker => (sr, r) => {
  const { f = 190, d = 0.11, bright = 5200, noise = 0.7, tone = 0.7, room = 0.18, drive = 1.5, snap = 0.5 } = o, k = r.range(0.985, 1.015), s = new Shot(sr, d * 4 + 0.2, r);
  s.tone({ f: f * 1.7 * k, f1: f * k, slide: 0.012, d: 0.055, amp: tone }).tone({ f: f * 1.62 * k, f1: f * 1.52 * k, slide: 0.02, d: 0.035, amp: tone * 0.5 });
  s.noise({ type: 'bp', f: bright, q: 0.45, d, amp: noise }).noise({ type: 'hp', f: 6500, d: d * 0.6, amp: noise * 0.35 }).noise({ type: 'bp', f: 2100, q: 0.9, d: d * 0.5, amp: noise * 0.45 }).noise({ type: 'bp', f: 3200, q: 0.6, d: 0.006, amp: snap });
  return s.drive(drive).room(room, 0.22, 6500).eq('hp', 110).eq('pk', 420, -3, 1.1).done(0.9, 0.04);
};
export const clap = (o: { f?: number; d?: number; n?: number; room?: number; spread?: number } = {}): Maker => (sr, r) => {
  const { f = 1500, d = 0.09, n = 4, room = 0.3, spread = 0.011 } = o, s = new Shot(sr, d * 4 + 0.25, r);
  for (let i = 0; i < n; i++) { const t = i * spread * r.range(0.8, 1.2), last = i === n - 1; s.noise({ t, f: f * r.range(0.93, 1.07), q: 1.1, d: last ? d : 0.006, amp: last ? 0.8 : 0.9 }).noise({ t, type: 'hp', f: 4200, d: last ? d * 0.5 : 0.004, amp: 0.3 }); }
  return s.room(room, 0.25, 6000).eq('hp', 500).done(0.85, 0.04);
};
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];
/** Six clashing squares through a high-pass: the classic recipe, plus noise for air. */
export const hat = (o: { d?: number; f?: number; tone?: number; pitch?: number; noise?: number; dur?: number } = {}): Maker => (sr, r) => {
  const { d = 0.035, f = 7600, tone = 0.5, pitch = 1.6, noise = 0.6 } = o, s = new Shot(sr, o.dur ?? Math.min(1.2, d * 6 + 0.02), r);
  for (const m of METAL) s.tone({ f: m * pitch * r.range(0.99, 1.01), wave: 'sq', d, amp: tone * 0.3, phase: r.next(), a: 0.0006 });
  s.eq('hp', f * 0.85, 0, 0.8); s.noise({ type: 'hp', f, d: d * 0.8, amp: noise }).noise({ type: 'bp', f: f * 1.3, q: 1, d: 0.005, amp: noise * 0.4 });
  return s.eq('hp', f * 0.7).eq('hs', 10500, -5).done(0.7, 0.01);
};
export const crash = (d = 0.7, f = 4200): Maker => (sr, r) => { const s = new Shot(sr, d * 3.6, r); for (const m of METAL) s.tone({ f: m * 2.63 * r.range(0.97, 1.03), wave: 'sq', d: d * 0.7, amp: 0.13, phase: r.next() }); s.eq('hp', 2600); s.noise({ type: 'hp', f, d, amp: 0.5 }).noise({ type: 'bp', f: 7500, q: 0.6, d: d * 0.35, amp: 0.5 }); return s.eq('hs', 11000, -4).done(0.7, 0.3); };
export const ride = (d = 0.32): Maker => (sr, r) => { const s = new Shot(sr, d * 4, r); s.modal([[2890, 0.4, d], [3970, 0.35, d * 0.8], [5230, 0.3, d * 0.7], [6810, 0.25, d * 0.5], [8420, 0.2, d * 0.4]], { spread: 0.006 }); s.noise({ type: 'hp', f: 7000, d: d * 0.5, amp: 0.22 }).noise({ type: 'bp', f: 4800, q: 2, d: 0.004, amp: 0.6 }); return s.eq('hp', 2200).done(0.6, 0.05); };
export const tom = (f = 95, d = 0.2, drive = 1.6): Maker => (sr, r) => new Shot(sr, d * 4, r).tone({ f: f * 1.6 * r.range(0.98, 1.02), f1: f, slide: 0.04, d, amp: 1 }).tone({ f: f * 2.4, f1: f * 1.59, slide: 0.03, d: d * 0.4, amp: 0.25 }).noise({ type: 'bp', f: 1800, q: 0.7, d: 0.012, amp: 0.4 }).noise({ type: 'lp', f: 700, d: 0.05, amp: 0.25 }).drive(drive).room(0.14, 0.3, 3500).done(0.9, 0.05);
export const rim = (f = 1720): Maker => (sr, r) => new Shot(sr, 0.16, r).modal([[f, 0.8, 0.014], [f * 0.46, 0.7, 0.018], [f * 2.32, 0.4, 0.008]], { spread: 0.01 }).noise({ f: 4200, q: 1, d: 0.003, amp: 0.5 }).room(0.25, 0.1, 5000).done(0.8, 0.02);
export const shaker = (d = 0.03, f = 6800): Maker => (sr, r) => new Shot(sr, d * 5 + 0.05, r).noise({ type: 'bp', f: f * r.range(0.95, 1.05), q: 1.1, a: d * 0.7, d, amp: 0.8 }).grains({ dur: d * 2, rate: 260, f, q: 2, d: 0.002, amp: 0.4 }).eq('hp', 3200).done(0.6);
export const tamb = (d = 0.08): Maker => (sr, r) => new Shot(sr, d * 5, r).modal([[5120, 0.4, d], [6730, 0.4, d * 0.8], [8350, 0.4, d * 0.7], [9870, 0.3, d * 0.5]], { spread: 0.03 }).grains({ dur: d * 1.5, rate: 180, f: 7800, q: 5, d: 0.006, amp: 0.7, fall: d }).noise({ type: 'hp', f: 6500, d: d * 0.4, amp: 0.3 }).done(0.6);
export const conga = (f = 220, slap = 0, d = 0.13): Maker => (sr, r) => new Shot(sr, d * 4 + 0.05, r).tone({ f: f * 1.12 * r.range(0.985, 1.015), f1: f, slide: 0.02, d: slap ? d * 0.4 : d, amp: 0.9 }).tone({ f: f * 1.68, d: 0.04, amp: 0.25 }).noise({ f: slap ? 2300 : 1100, q: 0.9, d: slap ? 0.018 : 0.008, amp: 0.35 + slap * 0.6 }).drive(1.3).room(0.12, 0.12, 4000).done(0.8, 0.03);
export const cowbell = (f = 562, d = 0.07): Maker => (sr, r) => new Shot(sr, d * 5, r).tone({ f, wave: 'sq', d, amp: 0.5 }).tone({ f: f * 1.504, wave: 'sq', d: d * 0.8, amp: 0.4 }).eq('bp', f * 1.6, 0, 1.1).noise({ f: 3000, d: 0.003, amp: 0.3 }).done(0.7);
export const snap = (): Maker => (sr, r) => new Shot(sr, 0.25, r).noise({ f: 2300, q: 2.2, d: 0.012, amp: 1 }).noise({ t: 0.006, f: 3100, q: 1.5, d: 0.02, amp: 0.6 }).tone({ f: 1500, f1: 900, slide: 0.006, d: 0.008, amp: 0.4 }).room(0.45, 0.18, 6500).done(0.75, 0.03);

/** Loom parts for The Mill: shuttle, heddle, beater, steam. */
export const clack = (f = 640, wood = 0.6): Maker => (sr, r) => new Shot(sr, 0.22, r).modal([[f, 0.7, 0.022], [f * 2.71, 0.4, 0.012], [f * 4.9, 0.3, 0.007], [3120 * r.range(0.85, 1.2), 0.2 * (1 - wood), 0.018], [4710 * r.range(0.85, 1.2), 0.14 * (1 - wood), 0.013]], { spread: 0.02 }).noise({ f: 2600, q: 0.8, d: 0.006, amp: 0.7 }).noise({ type: 'lp', f: 420, d: 0.02, amp: wood }).room(0.35, 0.14, 4500).drive(1.4).done(0.8, 0.02);
export const chain = (): Maker => (sr, r) => new Shot(sr, 0.2, r).grains({ dur: 0.09, rate: 130, f: 4600, fr: 0.45, q: 6, d: 0.005, amp: 1, fall: 0.05 }).done(0.6);
export const steam = (d = 0.09): Maker => (sr, r) => new Shot(sr, d * 5, r).noise({ type: 'bp', f: 5200, f1: 3400, slide: d, q: 0.7, a: 0.006, d, amp: 1 }).done(0.55, 0.03);
export const anvil = (f = 830): Maker => (sr, r) => new Shot(sr, 0.7, r).modal([[f, 0.4, 0.12], [f * 1.48, 0.4, 0.1], [f * 2.12, 0.35, 0.08], [f * 3.37, 0.3, 0.06], [f * 4.71, 0.2, 0.04]], { spread: 0.004 }).noise({ f: 3500, d: 0.005, amp: 0.6 }).room(0.4, 0.3, 5000).done(0.7, 0.05);

/** Transitions. */
export const riser = (secs: number, lo = 500, hi = 7000): Maker => (sr, r) => new Shot(sr, secs, r).noise({ type: 'bp', f: lo, f1: hi, slide: secs * 0.55, q: 1.6, dur: secs, hold: secs, a: secs * 0.9, amp: 0.8 }).tone({ f: 180, f1: 1100, slide: secs * 0.8, wave: 'saw', dur: secs, hold: secs, a: secs * 0.95, amp: 0.12 }).mul(t => Math.pow(t / secs, 1.6)).eq('hp', 250).done(0.7, 0.012);
export const revCrash = (secs: number): Maker => (sr, r) => { const s = new Shot(sr, secs, r); const c = crash(secs * 0.45)(sr, r); for (let i = 0; i < s.x.length; i++) s.x[s.x.length - 1 - i] = c[i] ?? 0; return s.done(0.6, 0.004); };
export const impact = (f = 42): Maker => (sr, r) => new Shot(sr, 2, r).tone({ f: 150, f1: f, slide: 0.06, d: 0.45, amp: 1 }).noise({ type: 'lp', f: 2600, f1: 180, slide: 0.12, d: 0.3, amp: 0.7 }).noise({ type: 'hp', f: 3500, d: 0.35, amp: 0.18 }).drive(2).room(0.3, 0.6, 3000).done(0.9, 0.4);
/** Surface noise with the odd pop, for the dusty one. */
export const vinyl = (secs: number): Maker => (sr, r) => new Shot(sr, secs, r).noise({ type: 'bp', f: 2600, q: 0.3, hold: secs, dur: secs, amp: 0.05, pink: true }).grains({ dur: secs - 0.02, rate: 9, f: 2600, fr: 0.5, q: 1.2, d: 0.0012, amp: 0.55 }).grains({ dur: secs - 0.02, rate: 34, f: 5200, q: 1, d: 0.0006, amp: 0.16 }).done(0.5, 0.002);
export const ticker = (f = 2400): Maker => (sr, r) => new Shot(sr, 0.12, r).modal([[f, 0.6, 0.01], [f * 1.83, 0.5, 0.007], [f * 0.42, 0.4, 0.014]], { spread: 0.01 }).noise({ f: 5200, d: 0.0015, amp: 0.8 }).room(0.2, 0.08, 6000).done(0.7);
