// Reads the score and lists anything that would sound like a mistake.
import type { Ev, Song } from '../synth/song.ts';
import { pc } from '../synth/song.ts';
const NAME = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], nm = (m: number) => NAME[m % 12] + (Math.floor(m / 12) - 1);
export interface HarmonyReport { notes: number; outOfScale: number; issues: string[]; }
export function checkHarmony(song: Song): HarmonyReport {
  const pitched = song.ev.filter(e => !e.kit && song.strips[e.strip].role !== 'fx' && song.strips[e.strip].role !== 'drum'), issues: string[] = [], key = pc(song.m.key), scale = new Set(song.m.scale.map(i => (key + i) % 12)); let out = 0;
  const where = (e: Ev) => `${e.strip} ${nm(e.midi)} bar ${Math.floor(e.step / 16)}.${(e.step % 16).toFixed(1)}`;
  const role = (e: Ev) => song.strips[e.strip].role;
  for (const e of pitched) {
    const c = song.at(Math.min(e.step, (song.m.bars + song.stingBars) * 16 - 0.01)), tones = new Set(c.ints.map(i => (c.root + i) % 12)); tones.add(c.bass); const p = e.midi % 12;
    if (!scale.has(p) && !tones.has(p)) { out++; if (!e.pass && e.len >= 1.5) issues.push(`out of key: ${where(e)} over ${c.sym}`); }
    if (role(e) === 'bass' && !e.pass && e.len >= 3 && e.step % 8 === 0 && !tones.has(p)) issues.push(`bass off the chord: ${where(e)} over ${c.sym}`);
    if (role(e) === 'lead' && !e.pass && !tones.has(p)) { // a long melody note a semitone above a chord tone grinds
      if (e.len >= 3.5 && tones.has((p + 11) % 12) && !(c.ints.includes(3) && p === (c.root + 2) % 12 && false)) issues.push(`lead avoid note: ${where(e)} over ${c.sym}`); }
  }
  // Sounding together: semitones (any octave) held for longer than an eighth, unless the chord itself contains both.
  const s = [...pitched].sort((a, b) => a.step - b.step);
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length && s[j].step < s[i].step + s[i].len; j++) {
    const a = s[i], b = s[j], ov = Math.min(a.step + a.len, b.step + b.len) - b.step; if (ov < 2 || a.pass || b.pass || a.strip === b.strip) continue; const d = Math.abs(a.midi - b.midi) % 12; if (d !== 1 && d !== 11) continue;
    const c = song.at(b.step), t = new Set([...c.ints.map(k => (c.root + k) % 12), c.bass]); if (t.has(a.midi % 12) && t.has(b.midi % 12)) continue; issues.push(`clash ${ov.toFixed(1)} steps: ${where(a)} / ${where(b)} over ${c.sym}`);
  }
  // Close intervals low down turn to mud.
  for (const e of s) if (role(e) === 'chord' && e.midi < 48) issues.push(`chord too low: ${where(e)}`); const lows = s.filter(e => role(e) === 'chord' && e.midi < 55);
  for (let i = 0; i < lows.length; i++) for (let j = i + 1; j < lows.length && lows[j].step === lows[i].step; j++) if (Math.abs(lows[i].midi - lows[j].midi) < 3 && lows[i].midi !== lows[j].midi) issues.push(`mud: ${where(lows[i])} with ${nm(lows[j].midi)}`);
  for (const e of s) { if (role(e) === 'bass' && (e.midi < 26 || e.midi > 62)) issues.push(`bass range: ${where(e)}`); }
  return { notes: pitched.length, outOfScale: out, issues: [...new Set(issues)] };
}
