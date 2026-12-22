// Score data: notes, chords and patterns as plain values, so harmony can be checked by a test rather than by ear.
import type { Instrument, NoteEv } from './voices.ts';
import type { Maker } from './drums.ts';
import type { EqType } from './dsp.ts';
import { Rng } from './dsp.ts';

/** 0 = low end (mono: kick, snare body, bass). 1 = groove (chords, hats). 2 = hype (hook, brass, extra percussion). */
export type Stem = 0 | 1 | 2;
export type Role = 'bass' | 'chord' | 'lead' | 'drum' | 'fx';
export interface Strip {
  stem: Stem; role: Role; inst?: Instrument; /** wanted loudness soloed, LUFS; tracks/levels.ts holds the measured gain that gets there */ lvl: number; pan?: number; rev?: number; del?: number; /** dB of kick sidechain */ duck?: number;
  hp?: number; lp?: number; eq?: [EqType, number, number, number][]; drive?: number; chorus?: [rate: number, mix: number]; comp?: number;
  /** ms late (+) or early (-): the pocket */ push?: number; /** ms of jitter */ loose?: number; mono?: boolean; swing?: number;
}
export interface Ev extends NoteEv { /** 16ths from the top, before feel */ step: number; len: number; strip: string; kit?: string; gain?: number; rate?: number; /** sit out the harmony check (approach notes, falls) */ pass?: boolean; choke?: string; }
export interface Chord { sym: string; root: number; bass: number; ints: number[]; }
export interface Auto { strip: string; param: 'gain' | 'lp' | 'hp' | 'rev' | 'del'; s0: number; s1: number; v0: number; v1: number; }
export interface Section { name: string; bar: number; bars: number; }

const PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export const pc = (n: string) => { let v = PC[n[0].toLowerCase()]; for (const c of n.slice(1)) v += c === '#' ? 1 : c === 'b' ? -1 : 0; return (v + 12) % 12; };
/** 'eb4' -> 63 */
export const note = (n: string) => { const m = /^([a-g])([#b]*)(-?\d)$/.exec(n); if (!m) throw new Error('bad note ' + n); let v = PC[m[1]] + (+m[3] + 1) * 12; for (const c of m[2]) v += c === '#' ? 1 : -1; return v; };
const Q: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '5': [0, 7], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '9': [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], '13': [0, 4, 10, 14, 21], m11: [0, 3, 7, 10, 14, 17],
  add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], sus4: [0, 5, 7], sus2: [0, 2, 7], '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 14], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], '7#9': [0, 4, 7, 10, 15], '7b9': [0, 4, 7, 10, 13], '69': [0, 4, 7, 9, 14], aug: [0, 4, 8],
};
export function chord(sym: string): Chord {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(sym); if (!m || !(m[2] in Q)) throw new Error('bad chord ' + sym); const root = pc(m[1]); return { sym, root, bass: m[3] ? pc(m[3]) : root, ints: Q[m[2]] };
}
/** Voice-lead: the inversion inside [lo, hi] that moves least from the last one. */
export function voice(c: Chord, lo: number, hi: number, prev: number[] | null, max = 4): number[] {
  let ints = c.ints.slice(); if (ints.length > max) ints = ints.filter(i => i !== 0); if (ints.length > max) ints = ints.filter(i => i !== 7); ints = ints.slice(0, Math.max(max, 3));
  const pcs = ints.map(i => (c.root + i) % 12); let best: number[] = [], bs = Infinity;
  for (let base = lo; base < lo + 12; base++) {
    if (!pcs.includes(base % 12)) continue; const v = [base]; const rest = pcs.filter(p => p !== base % 12).map(p => { let n = base - (base % 12) + p; while (n <= base) n += 12; return n; }).sort((a, b) => a - b); v.push(...rest); if (v[v.length - 1] > hi) continue;
    let s = 0; if (prev) for (const x of v) s += Math.min(...prev.map(y => Math.abs(x - y))); else s = Math.abs((v[0] + v[v.length - 1]) / 2 - (lo + hi) / 2); for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] === 1) s += v[i] < 60 ? 6 : 1.5; if (s < bs) { bs = s; best = v; }
  }
  if (!best.length) throw new Error(`no voicing for ${c.sym} in ${lo}..${hi}`); return best;
}

export interface SongMeta { id: string; bpm: number; key: string; scale: number[]; seed: number; /** 0 straight .. 0.33 triplet, on odd 16ths */ swing: number; bars: number; loopBar: number; hookBar: number; rev: [decay: number, size: number, damp: number]; echo: [steps: number, fb: number, tone: number]; spring?: boolean; master?: { thresh?: number; ratio?: number; eq?: [EqType, number, number, number][] }; }
export const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11], blues: [0, 2, 3, 4, 5, 6, 7, 9, 10] };
const VEL: Record<string, number> = { X: 1, x: 0.82, o: 0.6, g: 0.32, '-': -1, '.': 0 };
interface PatOpts { vel?: number; rate?: number; choke?: string; prob?: number; gain?: number; }

export class Song {
  ev: Ev[] = []; strips: Record<string, Strip> = {}; kit: Record<string, { mk: Maker; n: number }> = {}; chords: { step: number; len: number; c: Chord }[] = []; autos: Auto[] = []; sections: Section[] = []; ducks: number[] = []; levels: Record<string, number> = {};
  /** Goal sting: written in the bars after the last, over the hook's harmony. */
  stingBars = 0; private seed: number; private lastV: Record<string, number[]> = {}; private rng: Rng;
  constructor(readonly m: SongMeta) { this.seed = m.seed * 1000; this.rng = new Rng(m.seed); }
  strip(name: string, s: Strip): this { this.strips[name] = s; return this; }
  /** Register a drum sound; `n` round-robin variations. */
  drum(name: string, mk: Maker, n = 3): this { this.kit[name] = { mk, n }; return this; }
  section(name: string, bar: number, bars: number): this { this.sections.push({ name, bar, bars }); return this; }
  /** 'Em9 A13 | D' one bar per |, chords share the bar equally; '%' repeats the last. */
  harmony(bar: number, str: string, times = 1): this {
    const bars = str.split('|').map(b => b.trim().split(/\s+/)); let last = '';
    for (let t = 0; t < times; t++) bars.forEach((b, i) => b.forEach((sym, j) => { if (sym === '%') sym = last; last = sym; this.chords.push({ step: (bar + t * bars.length + i) * 16 + j * 16 / b.length, len: 16 / b.length, c: chord(sym) }); }));
    return this;
  }
  at(step: number): Chord { for (let i = this.chords.length - 1; i >= 0; i--) { const h = this.chords[i]; if (step >= h.step && step < h.step + h.len) return h.c; } throw new Error(`${this.m.id}: no chord at step ${step} (bar ${step / 16})`); }
  add(e: Omit<Ev, 'seed' | 'dur'> & { dur?: number }): this { this.ev.push({ dur: 0, seed: ++this.seed, ...e }); return this; }
  /** Drum pattern, 16 steps a bar, repeated to fill `bars`. X x o g = loud to ghost. */
  beat(strip: string, kit: string, bar: number, bars: number, pat: string, o: PatOpts = {}): this {
    const p = pat.replace(/[| ]/g, ''), P = p.length; if (P % 16 && 16 % P) throw new Error(`${this.m.id}/${kit}: pattern length ${P}`);
    for (let s = 0; s < bars * 16; s++) { const v = VEL[p[s % P]]; if (!(v > 0)) continue; if (o.prob !== undefined && this.rng.next() > o.prob) continue; const step = bar * 16 + s; this.add({ step, len: 1, midi: 0, vel: v * (o.vel ?? 1), strip, kit, rate: o.rate, choke: o.choke, gain: o.gain }); if (kit.startsWith('kick') && v > 0.5) this.ducks.push(step); }
    return this;
  }
  hit(strip: string, kit: string, step: number, vel = 1, o: PatOpts = {}): this { return this.add({ step, len: 1, midi: 0, vel, strip, kit, ...o }); }
  /** Melody: 'e5:3 g5 r:2 b4:2!' in 16ths; ! accent, ' staccato, ~ glide from the previous note, ? passing note, ^ ghosted. */
  mel(strip: string, bar: number, str: string, o: { vel?: number; oct?: number; gate?: number } = {}): this {
    let s = bar * 16, last: number | undefined, len = 2;
    for (const tk of str.replace(/\|/g, ' ').trim().split(/\s+/)) {
      const m = /^([a-gr][#b]*-?\d?)(?::([\d.]+))?([!'~?^]*)$/.exec(tk); if (!m) throw new Error(`${this.m.id}/${strip}: bad token ${tk}`); if (m[2]) len = +m[2]; const f = m[3];
      if (m[1] !== 'r') { const midi = note(m[1]) + 12 * (o.oct ?? 0); this.add({ step: s, len: len * (f.includes("'") ? 0.45 : o.gate ?? 0.94), midi, vel: Math.min(1, (o.vel ?? 0.8) * (f.includes('!') ? 1.2 : f.includes('^') ? 0.55 : 1)), strip, from: f.includes('~') ? last : undefined, pass: f.includes('?') || undefined }); last = midi; }
      s += len;
    }
    const n = s - bar * 16; if (Math.abs(n / 16 - Math.round(n / 16)) > 1e-6) throw new Error(`${this.m.id}/${strip} bar ${bar}: melody is ${n} steps`); return this;
  }
  /** Bass by chord degree: '1:3 r:1 5:2 8 b7 >:1' where 3 and 7 follow the chord, > and < lead into the next root from below and above. */
  bass(strip: string, bar: number, bars: number, pat: string, o: { lo?: number; vel?: number; gate?: number } = {}): this {
    const lo = o.lo ?? 28, tks = pat.replace(/\|/g, ' ').trim().split(/\s+/); let s = bar * 16, len = 2, last: number | undefined, i = 0; const end = s + bars * 16;
    while (s < end) {
      const tk = tks[i++ % tks.length], m = /^(r|>|<|b7|[1-9])([,+]*)(?::([\d.]+))?([!'~^]*)$/.exec(tk); if (!m) throw new Error(`${this.m.id}/${strip}: bad bass token ${tk}`); if (m[3]) len = +m[3];
      if (m[1] !== 'r') {
        const c = this.at(s), third = c.ints.find(x => x === 3 || x === 4) ?? c.ints.find(x => x === 5 || x === 2) ?? 7, sev = c.ints.find(x => x === 10 || x === 11 || x === 9) ?? 10, fifth = c.ints.includes(6) ? 6 : c.ints.includes(8) ? 8 : 7; let root = c.bass; while (root < lo) root += 12;
        let midi: number, pass = false; const slash = c.bass !== c.root, chordRoot = root + (slash ? (c.root - c.bass + 12) % 12 : 0);
        if (m[1] === '>' || m[1] === '<') { const nx = this.at(Math.min(s + len, this.lastStep())); let r = nx.bass; while (r < lo) r += 12; midi = r + (m[1] === '>' ? -1 : 1) + 12 * (root - r > 6 ? 1 : 0); pass = true; }
        else midi = m[1] === '1' ? root : m[1] === '8' ? root + 12 : chordRoot + ({ '2': 2, '3': third, '4': 5, '5': fifth, '6': 9, b7: c.ints.includes(10) || (!c.ints.includes(11) && !c.ints.includes(9) && this.m.scale.includes((c.root + 10 - pc(this.m.key) + 12) % 12)) ? 10 : 9, '7': sev, '9': 14 } as Record<string, number>)[m[1]];
        for (const ch of m[2]) midi += ch === ',' ? -12 : 12;
        this.add({ step: s, len: Math.min(len, end - s) * (m[4].includes("'") ? 0.4 : o.gate ?? 0.9), midi, vel: Math.min(1, (o.vel ?? 0.85) * (m[4].includes('!') ? 1.17 : m[4].includes('^') ? 0.5 : 1)), strip, from: m[4].includes('~') ? last : undefined, pass: pass || undefined }); last = midi;
      }
      s += len;
    }
    return this;
  }
  private lastStep() { const h = this.chords.reduce((a, b) => (b.step > a.step ? b : a)); return h.step; }
  /** Chords by rhythm: x hit, - hold, . rest. `roll` strums, ms per note. */
  comp(strip: string, bar: number, bars: number, pat: string, o: { lo?: number; hi?: number; vel?: number; roll?: number; max?: number; gate?: number; top?: boolean } = {}): this {
    const p = pat.replace(/[| ]/g, ''), lo = o.lo ?? 55, hi = o.hi ?? 76; if (p.length % 16) throw new Error(`${this.m.id}/${strip}: comp length ${p.length}`);
    for (let s = 0; s < bars * 16; s++) {
      const v = VEL[p[s % p.length]]; if (!(v > 0)) continue; let len = 1; while (s + len < bars * 16 && p[(s + len) % p.length] === '-') len++;
      const step = bar * 16 + s; let h: Chord, seg = step; const notes: [number, number, number][] = [];
      while (seg < step + len) { h = this.at(seg); let e = seg + 1; while (e < step + len && this.at(e) === h) e++; const vs = voice(h, lo, hi, this.lastV[strip] ?? null, o.max ?? 4); this.lastV[strip] = vs; (o.top ? vs.slice(-1) : vs).forEach((m, i) => notes.push([seg + i * (o.roll ?? 0) / 1000 * this.m.bpm / 15, e - seg, m])); seg = e; } // a held chord is re-voiced where the harmony moves
      for (const [st, l, m] of notes) this.add({ step: st, len: l * (o.gate ?? 0.95), midi: m, vel: v * (o.vel ?? 0.85), strip });
    }
    return this;
  }
  /** Arpeggiate the current chord: digits pick chord tones upward, . rests. */
  arp(strip: string, bar: number, bars: number, pat: string, o: { lo?: number; hi?: number; vel?: number; len?: number; accent?: number } = {}): this {
    const p = pat.replace(/[| ]/g, ''); for (let s = 0; s < bars * 16; s++) { const c = p[s % p.length]; if (c === '.') continue; const step = bar * 16 + s, vs = voice(this.at(step), o.lo ?? 60, o.hi ?? 84, null, 4), k = +c; this.add({ step, len: o.len ?? 0.9, midi: vs[k % vs.length] + 12 * Math.floor(k / vs.length), vel: (o.vel ?? 0.7) * (s % (o.accent ?? 4) === 0 ? 1.15 : 0.9), strip }); } return this;
  }
  auto(strip: string, param: Auto['param'], b0: number, b1: number, v0: number, v1: number): this { this.autos.push({ strip, param, s0: b0 * 16, s1: b1 * 16, v0, v1 }); return this; }
  /** Remove a strip's events in a bar range (fills, drops). */
  cut(strip: string | string[], b0: number, b1: number): this { const n = ([] as string[]).concat(strip); this.ev = this.ev.filter(e => !(n.includes(e.strip) && e.step >= b0 * 16 - 0.01 && e.step < b1 * 16 - 0.01)); if (n.some(x => x === 'kick' || x === 'drums')) this.ducks = this.ducks.filter(s => s < b0 * 16 || s >= b1 * 16); return this; }
}
