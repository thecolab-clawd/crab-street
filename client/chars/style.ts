// How each person carries themselves. Same skeleton, same football; nobody else's walk.
import type { Appearance } from '../../shared/types.ts';
import { ROSTER } from '../../shared/content/roster.ts';

export interface Style {
  swing: number;   // arm swing
  elbow: number;   // added elbow bend, radians
  out: number;     // elbows carried away from the ribs
  twist: number;   // hips against shoulders
  sway: number;    // hips side to side
  bounce: number;  // up and down
  lift: number;    // how high the heels and knees come
  lean: number;    // trunk ahead of the hips when running, radians
  chest: number;   // + puffed out, - hunched
  nod: number;     // chin up (-) or down (+), radians
  roll: number;    // shoulders rolling with each step
  wide: number;    // extra half stance, metres
  toes: number;    // feet turned out, radians
  cadence: number; // steps per second against the usual
  loose: number;   // spring of the arms: low is floppy and late, high is crisp
  damp: number;    // under 0.6 the arms overshoot
  low: number;     // sits this much lower, metres
  idle: string;    // how they wait
}
const base: Style = { swing: 1, elbow: 0, out: 0, twist: 1, sway: 1, bounce: 1, lift: 1, lean: 0, chest: 0, nod: 0, roll: 0, wide: 0, toes: 0, cadence: 1, loose: 4.6, damp: 0.62, low: 0, idle: 'hip' };
const mk = (o: Partial<Style>): Style => ({ ...base, ...o });
/** By build, for people somebody made themselves. */
const BUILD: Record<Appearance['body'], Style[]> = {
  slim: [mk({ bounce: 1.15, lift: 1.1, loose: 5.4, idle: 'spin' }), mk({ sway: 1.2, twist: 1.15, idle: 'hip' }), mk({ swing: 0.85, elbow: 0.2, idle: 'folded' })],
  athletic: [mk({ lean: 0.03, idle: 'ballhip' }), mk({ bounce: 1.1, sway: 1.15, idle: 'foot' }), mk({ roll: 0.5, idle: 'stretch' })],
  stocky: [mk({ bounce: 0.75, lift: 0.82, sway: 1.35, out: 0.2, wide: 0.02, roll: 0.7, toes: 0.12, idle: 'folded' }), mk({ out: 0.24, chest: 0.05, roll: 0.9, wide: 0.02, idle: 'foot' })],
  tall: [mk({ bounce: 1.25, cadence: 0.94, loose: 3.8, idle: 'ballhip' }), mk({ lift: 0.9, chest: -0.04, nod: 0.05, idle: 'hip' })],
  curvy: [mk({ sway: 1.5, twist: 1.1, idle: 'hip' }), mk({ sway: 1.4, bounce: 0.9, idle: 'foot' })],
};
const CAST: Record<string, Style> = {
  mele: mk({ swing: 0.85, out: 0.26, twist: 0.8, sway: 1.5, bounce: 0.7, lift: 0.78, chest: 0.05, roll: 1.1, wide: 0.03, toes: 0.14, cadence: 0.96, loose: 4, low: 0.012, idle: 'folded' }),      // a piano on the move
  gordon: mk({ swing: 0.6, elbow: -0.35, twist: 0.45, sway: 0.5, bounce: 0.6, lift: 0.66, lean: -0.05, chest: 0.02, nod: -0.03, toes: 0.16, cadence: 1.05, loose: 6.5, damp: 0.95, idle: 'foot' }), // has not stretched since 1986
  priya: mk({ swing: 1.05, elbow: 0.15, twist: 1.15, bounce: 1.1, lift: 1.15, lean: 0.05, cadence: 1.07, loose: 5.8, idle: 'watch' }),                                                               // late, quickly
  zeke: mk({ swing: 1.05, elbow: -0.1, bounce: 1.45, lift: 1.1, sway: 1.1, chest: 0.03, nod: -0.04, roll: 0.5, cadence: 0.92, loose: 3.4, damp: 0.5, idle: 'spin' }),                               // springs
  bex: mk({ swing: 1.2, out: 0.14, twist: 1.2, lean: 0.07, chest: -0.03, nod: 0.05, cadence: 1.05, loose: 5.4, idle: 'crack' }),                                                                      // spoiling for it
  callum: mk({ swing: 0.7, elbow: 0.35, out: -0.05, twist: 0.6, sway: 0.5, bounce: 0.9, lift: 1.05, lean: -0.04, chest: 0.01, nod: -0.02, loose: 7, damp: 0.95, idle: 'folded' }),                     // by the book
  ingrid: mk({ swing: 0.65, elbow: 0.3, out: 0.12, twist: 0.7, sway: 1.35, bounce: 0.6, lift: 0.6, lean: 0.06, chest: -0.1, nod: 0.0, cadence: 1.16, loose: 5.5, damp: 0.8, idle: 'tea' }),          // small steps, no mercy
  roxy: mk({ swing: 1.0, elbow: -0.1, sway: 1.3, twist: 1.2, chest: -0.05, nod: 0.06, roll: 1.3, loose: 3.8, damp: 0.5, idle: 'slouch' }),                                                            // prowls
  faisal: mk({ swing: 0.8, elbow: 0.1, out: 0.16, twist: 0.75, sway: 1.3, bounce: 0.75, lift: 0.8, lean: -0.03, chest: 0.04, toes: 0.2, loose: 4.8, idle: 'explain' }),                               // belly first
  odette: mk({ swing: 0.95, elbow: 0.05, out: -0.02, twist: 1.1, bounce: 1.05, lift: 1.22, lean: 0.01, chest: 0.04, nod: -0.05, cadence: 0.95, loose: 5, damp: 0.75, idle: 'ballhip' }),            // glides
  kahu: mk({ swing: 0.85, elbow: -0.35, out: 0.1, sway: 1.35, twist: 1.15, bounce: 0.95, lift: 0.9, lean: -0.04, roll: 0.7, low: 0.015, loose: 3, damp: 0.45, idle: 'behind' }),                      // the tide is in no hurry
  tama: mk({ swing: 1.05, twist: 1.1, bounce: 1.1, lift: 1.12, lean: 0.03, cadence: 1.04, loose: 4.2, damp: 0.6, idle: 'stretch' }),                                                               // long roads
  niko: mk({ swing: 1.1, elbow: 0.15, bounce: 1.05, lift: 1.18, lean: 0.06, cadence: 1.08, loose: 6, damp: 0.8, idle: 'spin' }),                                                                     // already gone
  sol: mk({ swing: 1.1, twist: 1.1, sway: 1.45, bounce: 1.35, lift: 1.1, loose: 4.8, damp: 0.5, idle: 'stretch' }),                                                                                 // third coffee
  jun: mk({ swing: 0.75, elbow: 0.3, out: -0.05, twist: 0.7, sway: 0.4, bounce: 0.75, lift: 0.95, lean: 0.07, nod: 0.05, cadence: 1.06, loose: 8, damp: 1, idle: 'nod' }),                            // no wasted frames
  shane: mk({ swing: 1.0, out: 0.3, sway: 1.1, bounce: 0.85, lift: 0.85, chest: 0.09, nod: -0.06, roll: 1.4, wide: 0.025, toes: 0.22, loose: 3.8, damp: 0.55, idle: 'thumbs' }),                      // carrying invisible carpets
};
const CRAB = mk({ sway: 1.6, bounce: 1.1, roll: 1, wide: 0.05, toes: 0.35, twist: 0.5, cadence: 1.12, idle: 'crab' }), DAVE = mk({ swing: 0.6, twist: 0.5, sway: 0.4, bounce: 0.8, lift: 1.05, lean: -0.08, chest: 0.05, nod: -0.05, elbow: 0.15, loose: 6, damp: 0.9, idle: 'butler' });
export function styleOf(l: Appearance, seed: number): Style {
  if (l.species === 'crab') return CRAB; if (l.species === 'dave') return DAVE;
  const r = ROSTER.find(q => q.look.head === l.head && q.look.body === l.body && q.look.hair === l.hair && q.look.skin === l.skin); if (r && CAST[r.id]) return CAST[r.id];
  const b = BUILD[l.body] ?? BUILD.athletic; return b[Math.floor(seed * 997) % b.length];
}
