// Who wears what. Real football's rule: the home side keeps its shirt, the visitors change if the two could be confused, and nobody
// matches the grass. Pure and deterministic, so every machine in an online match picks the same shirts without a word about it.
import type { Appearance, CourtId, Kit, TeamInfo } from '../../shared/types.ts';

export type Lab = [number, number, number];
const lin = (v: number) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), f3 = (t: number) => (t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const rgb = (hex: string): Lab => { const n = parseInt(hex.slice(1), 16) || 0; return [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)]; };
const toLab = ([r, g, b]: Lab): Lab => { const x = f3((r * .4124 + g * .3576 + b * .1805) / .9505), y = f3(r * .2126 + g * .7152 + b * .0722), z = f3((r * .0193 + g * .1192 + b * .9505) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
export const lab = (hex: string) => toLab(rgb(hex));
/** Lightness counts a little extra: it is what survives colour blindness, a dark room and a cheap television. */
export const apart = (a: Lab, b: Lab) => Math.hypot((a[0] - b[0]) * 1.25, a[1] - b[1], a[2] - b[2]);
const SHARE: Record<Kit['pattern'], number> = { plain: 0, sash: .16, hoops: .5, stripes: .5, halves: .5, checks: .5, fade: .4, splat: .4 };
/** What a shirt averages out to from the far side of a pitch. */
export const shirt = (k: Kit): Lab => { const a = rgb(k.primary), b = rgb(k.secondary), s = SHARE[k.pattern] ?? 0; return toLab([0, 1, 2].map(i => a[i] * (1 - s) + b[i] * s) as Lab); };
/** The paint people stand on, as it looks under each court's lights. */
const FLOOR: Record<CourtId, string[]> = { krd: ['#4f8492', '#b8557a'], bluff: ['#8a7460', '#2f6462'], mill: ['#8d5b38', '#5a2426'] };
/** Dave's suit. An outfielder in black is a third goalkeeper. */
const SUIT = lab('#1b1c22');
const PALE = '#f3efe4', INKY = '#1d1f24';
/** The change shirts a club would own: swapped, third colour, and the plain light one every kit man keeps in the van. Then the small
    alterations: the same shirt without its pattern, or with the light trim below the waist, because dark shorts on a dark court are a floating shirt. */
function wardrobe(k: Kit): { k: Kit; fuss: number }[] {
  const base = [{ k, fuss: 0 }, { k: { ...k, primary: k.secondary, secondary: k.primary }, fuss: 12 }, { k: { ...k, primary: k.accent, secondary: k.primary, accent: k.secondary }, fuss: 18 }, { k: { ...k, primary: PALE, secondary: lab(k.primary)[0] > 75 ? INKY : k.primary, pattern: 'plain' as const }, fuss: 15 }];
  return base.flatMap(o => [o, ...(o.k.pattern === 'plain' ? [] : [{ k: { ...o.k, pattern: 'plain' as const }, fuss: o.fuss + 6 }])]).flatMap(o => [o, { k: { ...o.k, secondary: o.k.accent, accent: o.k.secondary }, fuss: o.fuss + 4 }]);
}
const short = (want: number, got: number) => Math.max(0, want - got);
function own(k: Kit, court: CourtId) {
  const s = shirt(k), p = lab(k.primary), leg = lab(k.secondary); return FLOOR[court].reduce((n, h, i) => n + short(34, apart(p, lab(h))) * (i ? .3 : .5), 0) + short(44, Math.min(apart(s, SUIT), apart(p, SUIT))) * 1.2 + short(20, Math.abs(leg[0] - lab(FLOOR[court][0])[0])) * .45 + short(12, apart(p, leg)) * 2;
}
const clash = (a: Kit, b: Kit) => { const pa = lab(a.primary), pb = lab(b.primary), d = Math.min(apart(shirt(a), shirt(b)), apart(pa, pb)); return short(80, d) * .5 + short(56, d) * 2.5 + short(20, Math.abs(pa[0] - pb[0])) * .5; };

/** The visitors change first; the home side only when nothing the visitors own will do. */
export function pickKits(teams: readonly [TeamInfo, TeamInfo], court: CourtId): [Kit, Kit] {
  const A = wardrobe(teams[0].kit), B = wardrobe(teams[1].kit); let best: [Kit, Kit] = [A[0].k, B[0].k], low = Infinity;
  for (const a of A) for (const b of B) { const c = a.fuss * 1.7 + b.fuss + own(a.k, court) + own(b.k, court) + clash(a.k, b.k); if (c < low - 1e-9) { low = c; best = [a.k, b.k]; } }
  return best;
}

const COATS = new Set(['hoodie', 'crophoodie', 'bomber', 'puffer', 'swanny', 'track', 'hivis']), LONGS = new Set(['jeans', 'cargo', 'joggers', 'track', 'stubbies']);
/** The same person in a team shirt: hair, hat, face, shoes and accessories stay theirs, coats and long trousers wait on the bench. */
export function kitted(l: Appearance): Appearance {
  if (l.species !== 'human') return l;
  return { ...l, useKit: true, top: COATS.has(l.top) ? (l.number % 3 ? 'jersey' : 'longsleeve') : l.top, bottom: LONGS.has(l.bottom) ? (l.number % 2 ? 'longshorts' : 'shorts') : l.bottom };
}
/** Rings, discs and rims need a colour that glows: the shirt's, lifted if the shirt is too dark to carry it. */
export function beacon(k: Kit): string { const [L] = lab(k.primary); if (L >= 42) return k.primary; const n = parseInt(k.primary.slice(1), 16) || 0, up = 1 + (46 - L) / 40, c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.min(255, Math.round((v + 10) * up))); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); }
