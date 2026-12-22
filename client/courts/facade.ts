// Street-front buildings with modelled windows. Rooms behind the glass come from createRooms.
import { Batch, em, sf, type Surf } from '../render/uber.ts';
import type { Win } from '../render/city.ts';
import type { Rng } from '../render/util.ts';
import { DARK, GALV, neon } from './props.ts';
export interface FacadeO { x: number; z: number; ry: number; w: number; y0: number; h: number; wall: Surf; trim: Surf; style: 'villa' | 'deco' | 'block' | 'ware'; lit: number; depth?: number; floor?: number }
/** Origin is the middle of the building's front, facing local +z. */
export function facade(b: Batch, wins: Win[], R: Rng, o: FacadeO) {
  const d = o.depth ?? 9, F = o.floor ?? 3.3, n = Math.max(1, Math.floor(o.h / F)), bay = o.style === 'block' ? 3 : 2.5, nb = Math.max(1, Math.floor((o.w - .8) / bay)), bw = (o.w - .8) / nb, c = Math.cos(o.ry), s = Math.sin(o.ry);
  b.push(o.x, o.y0, o.z, o.ry); b.box(o.wall, o.w, o.h, d, 0, 0, -d / 2, 0, 0, 0, .01);
  const win = (x: number, y: number, w: number, h: number) => { const lit = R.chance(o.lit) ? R.r(.5, 1.25) : 0; wins.push({ x: o.x + c * x + s * .03, y: o.y0 + y, z: o.z - s * x + c * .03, ry: o.ry, w, h, lit }); b.box(o.trim, w + .3, .11, .22, x, y - h / 2 - .14, .07); b.box(o.trim, w + .24, .13, .13, x, y + h / 2 + .01, .04); if (!Batch.lean) for (const e of [-1, 1]) b.box(o.trim, .1, h + .06, .09, x + e * (w / 2 + .05), y - h / 2 - .03, .03); };
  for (let f = 0; f < n; f++) {
    const y = f * F + F * .54; for (let i = 0; i < nb; i++) { const x = -o.w / 2 + .4 + (i + .5) * bw; if (o.style === 'block') { win(x, y, bw - .5, 1.9); if (R.chance(.35)) { b.box(sf('steel', '#aeb4b4', .5, .3), .8, .5, .35, x + bw * .2, y - 1.6, .2); } } else if (o.style === 'ware') win(x, y, 1.7, 1.8); else if (R.chance(.93)) { win(x, y, o.style === 'deco' ? 1.25 : 1.05, 1.95); if (o.style === 'villa') { b.box(o.trim, 1.6, .1, .34, x, y + 1.12, .12); if (!Batch.lean) { b.box(o.trim, .16, .3, .24, x - .62, y + .84, .09); b.box(o.trim, .16, .3, .24, x + .62, y + .84, .09); } } } }
    if (f) b.box(o.trim, o.w + .1, .13, .18, 0, f * F - .06, .05); if (o.style === 'deco') for (let i = 0; i <= nb; i++) b.box(o.wall, .34, F, .24, -o.w / 2 + .4 + i * bw, f * F, .06);
  }
  // Parapet with a bit of character per style.
  b.box(o.trim, o.w + .5, .22, .6, 0, o.h - .1, .12); b.box(o.wall, o.w, .8, .3, 0, o.h, -.1); b.box(o.trim, o.w + .16, .1, .44, 0, o.h + .8, -.1);
  if (o.style === 'villa') { /* stepped gable with a cornice and a date panel, the usual finish on a 1910s shop row */ b.box(o.wall, 4.6, 1.25, .34, 0, o.h + .75, -.08); b.box(o.trim, 5, .16, .6, 0, o.h + 1.98, -.06); b.box(o.wall, 2.6, .6, .34, 0, o.h + 2.12, -.08); b.box(o.trim, 2.9, .13, .55, 0, o.h + 2.7, -.06); b.box(o.trim, 2.7, .62, .06, 0, o.h + 1.08, .1); for (const e of [-1, 1]) b.box(o.trim, .3, 1.25, .46, e * 2.3, o.h + .75, -.06); if (!Batch.lean) for (let i = 0; i < Math.floor(o.w / .8); i++) b.box(o.trim, .16, .22, .26, -o.w / 2 + .5 + i * .8, o.h - .32, .16); for (const e of [-1, 1]) { b.box(o.trim, .4, 1.3, .4, e * (o.w / 2 - .3), o.h, -.1); b.ball(o.trim, .24, e * (o.w / 2 - .3), o.h + 1.5, -.1, 10); } }
  if (o.style === 'deco') for (let i = -2; i <= 2; i++) b.box(o.wall, .5, 1.6 - Math.abs(i) * .35, .35, i * .55, o.h, .05);
  b.bar(GALV, .06, [o.w / 2 - .25, 0, .12], [o.w / 2 - .25, o.h, .12], 6); b.pop();
}
/** Shop-front sign box hung off a wall: dark tray, tube lettering, standoffs. */
export function signBox(b: Batch, s: string, h: number, color: string, e: number, ch = 0, tray = '#14161c') { const S = em(color, e, ch), n = [...s].length, w = n * h * .92 + h * .3; b.box(sf('steel', tray, .5, .4), w, h * 1.5, .12, 0, -h * .25, -.12); b.push(0, 0, .04); neon(b, s, h, S, h * .036); b.pop(); for (const x of [-1, 1]) b.box(DARK, .06, h * 1.7, .2, x * w * .4, -h * .35, -.22); return w; }
