// What a look's head-hair ids mean to the skin shader: clipped scalp, brows and beard shadow.
import type { Appearance } from '../../shared/types.ts';
type V4 = [number, number, number, number];
/** Hair drawn on the scalp under or instead of a model: [top, sides, shaved line, 1: sides fade to skin at the ear]. */
const SCALP: Record<string, V4> = {
  shaved: [0.12, 0.12, 0, 0], buzz: [0.92, 0.85, 0, 0], buzzfade: [0.95, 0.75, 0, 1], fade: [1, 0.8, 0, 1], skinline: [1, 0.8, 1, 1], crop: [1, 0.8, 0, 1], cornrows: [0.55, 0.55, 0, 0], boxbraids: [0.6, 0.6, 0, 0], locs: [0.75, 0.75, 0, 0], twists: [1, 0.8, 0, 1], curls: [1, 0.8, 0, 1], spikes: [1, 0.8, 0, 1], hightop: [1, 0.85, 0, 1], mohawk: [0.95, 0.75, 0, 1], sidepart: [1, 0.85, 0, 1], slick: [1, 0.75, 0, 1], undercut: [1, 0.75, 0, 1], quiff: [1, 0.85, 0, 1], middlepart: [1, 0.85, 0, 1], topknot: [1, 0.75, 0, 1], mullet: [1, 0.8, 0, 1],
};
export const scalpOf = (l: Appearance): V4 => SCALP[l.hair] ?? [1, 1, 0, 0];
/** Brows: [thickness, arch, density, how much further in they start]. */
const BROW: Record<string, V4> = { natural: [1, 0, 0.92, 0], flat: [1, -0.7, 0.92, 0], arched: [0.85, 1, 0.92, 0], thick: [1.35, 0, 1, 0.0015], bushy: [1.5, -0.2, 1, 0.003], thin: [0.62, 0.35, 0.85, 0], slit: [1, 0.1, 0.92, 0] };
export const browOf = (l: Appearance, sex: 'm' | 'f'): V4 => { const b = BROW[l.brows] ?? BROW.natural; return sex === 'f' ? [b[0] * 0.9, b[1] * 0.6 + 0.12, b[2], b[3] - 0.001] : b; };
/** Beard drawn on the skin: [jaw, moustache, chin, shadow]. */
const BEARD: Record<string, V4> = { none: [0.12, 0.14, 0.14, 0.5], stubble: [0.6, 0.62, 0.66, 1], short: [0.95, 0.95, 1, 1], full: [1, 1, 1, 1], big: [1, 1, 1, 1], goatee: [0.2, 0.85, 1, 1], handlebar: [0.22, 1, 0.25, 1], moustache: [0.16, 1, 0.18, 1], chops: [1, 0.2, 0.2, 1] };
export const beardOf = (l: Appearance, sex: 'm' | 'f'): V4 => (l.species === 'crab' || sex === 'f' ? [0, 0, 0, 0] : BEARD[l.beard] ?? BEARD.none);
