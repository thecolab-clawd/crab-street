// Display names are the only free text in the game. Letters of any script, digits, a little punctuation, nothing invisible.
import { NAME_MAX } from '../shared/net/protocol.ts';
// Stored rot13 so this file can be read at work. Basic on purpose: it stops the lazy, not the determined.
// A trailing '-' marks words that sit inside innocent ones (therapist, Nazir): those only count when they stand alone.
const WORDS = 'shpx phag avttre avttn snttbg cnxv- ergneq encvfg- cnrqb crqbcuvyr cbea- juber fyhg qvpxurnq jnaxre ovgpu nffubyr zbgureshpxre obyybpxf gjng- uvgyre anmv- xxx- xvxr- fcvp- puvax- jbt- genaal- pbpxfhpxre qvyqb cravf intvan'.split(' ')
  .map(w => ({ alone: w.endsWith('-'), w: w.replace('-', '').replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)) }));
const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '!': 'i' };
const folded = (c: string) => LEET[c] ?? c.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  let s = raw.slice(0, 200).normalize('NFKC').replace(/[^\p{L}\p{N}\p{M} _.'!-]/gu, '').replace(/(\p{M})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim();
  s = [...s].slice(0, NAME_MAX).join('').trim();
  if (!/[\p{L}\p{N}]/u.test(s)) return 'Player';
  // Match on letters only, so spacing and punctuation do not help, then star out the originals.
  const chars = [...s], at: number[] = []; let flat = '';
  chars.forEach((c, i) => { for (const f of folded(c)) if (/[\p{L}\p{N}]/u.test(f)) { flat += f; at.push(i); } });
  const word = (i: number) => i >= 0 && i < chars.length && /[\p{L}\p{N}]/u.test(chars[i]);
  for (const { w, alone } of WORDS) for (let i = flat.indexOf(w); i >= 0; i = flat.indexOf(w, i + 1)) {
    const a = at[i], b = at[i + w.length - 1]; if (alone && (word(a - 1) || word(b + 1))) continue;
    for (let k = a; k <= b; k++) if (chars[k] !== ' ') chars[k] = '*';
  }
  return chars.join('');
}
