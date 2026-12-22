// Surface library: every solid prop in a court samples one texture array, so a whole set merges into a single draw call.
// Colours are near-white multipliers; the real colour is in the vertices. Alpha is a roughness multiplier.
import * as THREE from 'three';
import { canvas, normalPixels, rng, type Ctx, type Rng } from './util.ts';

export const LAYERS = ['plain', 'brick', 'concrete', 'planks', 'corrugated', 'steel', 'knit', 'yarn', 'blocks', 'gravel', 'louvre', 'tiles'] as const;
export type Layer = (typeof LAYERS)[number] | 'atlas';
/** Metres covered by one repeat. */
export const LAYER_M: Record<Layer, number> = { plain: 3, brick: 1.8, concrete: 3.5, planks: 1.6, corrugated: 1.2, steel: 2.2, knit: .5, yarn: .5, blocks: 1.6, gravel: 2, louvre: .6, tiles: 1.2, atlas: 1 };
export const layerId = (l: Layer) => (l === 'atlas' ? 15 : LAYERS.indexOf(l));

const g = (l: number, a = 1) => `rgba(${l | 0},${l | 0},${l | 0},${a})`;
/** Draw at every wrapped position so tiles have no seams. */
const wrap = (w: number, x: number, y: number, r: number, f: (x: number, y: number) => void) => { for (const a of [-w, 0, w]) for (const b of [-w, 0, w]) if (x + a > -r && x + a < w + r && y + b > -r && y + b < w + r) f(x + a, y + b); };
export function blotch(x: Ctx, w: number, R: Rng, n: number, r0: number, r1: number, a: number, lo = 0, hi = 255) {
  for (let i = 0; i < n; i++) { const r = R.r(r0, r1), l = R.chance(.5) ? lo : hi; wrap(w, R.r(0, w), R.r(0, w), r, (p, q) => { const k = x.createRadialGradient(p, q, 0, p, q, r); k.addColorStop(0, g(l, a)); k.addColorStop(1, g(l, 0)); x.fillStyle = k; x.fillRect(p - r, q - r, r * 2, r * 2); }); }
}
export const speck = (x: Ctx, w: number, R: Rng, n: number, a: number, s = 2) => { for (let i = 0; i < n; i++) { x.fillStyle = g(R.r(0, 255), a); x.fillRect(R.r(0, w), R.r(0, w), R.r(.7, s), R.r(.7, s)); } };
const fill = (x: Ctx, w: number, l: number) => { x.fillStyle = g(l); x.fillRect(0, 0, w, w); };
const crack = (x: Ctx, w: number, R: Rng, n: number, style: string, lw: number) => { x.strokeStyle = style; for (let i = 0; i < n; i++) { const sx = R.r(0, w), sy = R.r(0, w), t0 = R.r(0, 6.3), seed = Array.from({ length: 22 }, () => [R.r(-.6, .6), R.r(4, 16)]); wrap(w, sx, sy, 200, (p, q) => { let t = t0; x.lineWidth = lw; x.beginPath(); x.moveTo(p, q); for (const [d, l] of seed) { t += d; p += Math.cos(t) * l; q += Math.sin(t) * l; x.lineTo(p, q); } x.stroke(); }); } };
const drips = (x: Ctx, w: number, R: Rng, n: number, a: number) => { for (let i = 0; i < n; i++) { const px = R.r(0, w), y = R.r(-w * .3, w), l = R.r(40, 220), s = R.r(2, 14), k = x.createLinearGradient(0, y, 0, y + l); k.addColorStop(0, g(0, a)); k.addColorStop(1, g(0, 0)); x.fillStyle = k; x.fillRect(px, y, s, l); } };

type Draw = (h: Ctx, c: Ctx, r: Ctx, w: number, R: Rng) => number; // returns normal strength
const DRAW: Record<(typeof LAYERS)[number], Draw> = {
  plain(h, c, r, w, R) { fill(h, w, 128); blotch(h, w, R, 60, 8, 60, .1); speck(h, w, R, 3000, .05); fill(c, w, 232); blotch(c, w, R, 24, 40, 160, .07); drips(c, w, R, 10, .05); fill(r, w, 220); blotch(r, w, R, 30, 20, 120, .2); return 1; },
  brick(h, c, r, w, R) {
    fill(h, w, 46); fill(c, w, 118); fill(r, w, 245); const N = 16, C = 6, bw = w / C, bh = w / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < C; i++) {
      const x = (i + (j % 2) * .5) * bw, y = j * bh, l = R.r(130, 190), k = R.r(168, 246), warm = R.r(-16, 18), tilt = R.r(-1, 1);
      for (const o of [0, -w]) { h.fillStyle = g(l); h.beginPath(); h.roundRect(x + o + 2.2, y + 2.2 + tilt * .4, bw - 4.4, bh - 4.4, 3); h.fill(); c.fillStyle = `rgb(${k},${k - 8 + warm * .4 | 0},${k - 14 - warm | 0})`; c.beginPath(); c.roundRect(x + o + 2, y + 2, bw - 4, bh - 4, 3); c.fill(); }
    }
    blotch(h, w, R, 160, 2, 9, .35); speck(h, w, R, 7000, .16); blotch(c, w, R, 24, 30, 120, .16, 0, 160); drips(c, w, R, 16, .12); speck(c, w, R, 4000, .08); return 3.2;
  },
  concrete(h, c, r, w, R) { fill(h, w, 140); blotch(h, w, R, 90, 6, 60, .12); speck(h, w, R, 9000, .12); crack(h, w, R, 5, g(20, .9), 1.6); fill(c, w, 206); blotch(c, w, R, 60, 14, 130, .1); speck(c, w, R, 9000, .08); crack(c, w, R, 5, g(40, .5), 1.4); drips(c, w, R, 18, .09); fill(r, w, 226); blotch(r, w, R, 40, 20, 120, .16); return 1.8; },
  planks(h, c, r, w, R) {
    fill(h, w, 20); fill(c, w, 60); fill(r, w, 235); const N = 8, bh = w / N;
    for (let j = 0; j < N; j++) {
      const y = j * bh, k = R.r(170, 240), cut = R.r(0, w); h.fillStyle = g(R.r(140, 185)); h.fillRect(0, y + 1.6, w, bh - 3.2); c.fillStyle = `rgb(${k},${k - 6 | 0},${k - 14 | 0})`; c.fillRect(0, y + 1.6, w, bh - 3.2);
      for (const x of [h, c]) { x.save(); x.beginPath(); x.rect(0, y + 2, w, bh - 4); x.clip(); }
      for (let q = 0; q < 26; q++) { const yy = y + R.r(0, bh), a = R.r(.05, .32), amp = R.r(1, 5), ph = R.r(0, 6.28), lw = R.r(.6, 2); for (const x of [h, c]) { x.strokeStyle = g(x === h ? 40 : 50, a); x.lineWidth = lw; x.beginPath(); for (let i = 0; i <= 16; i++) x.lineTo(i / 16 * w, yy + Math.sin(i / 16 * 6.283 + ph) * amp); x.stroke(); } }
      if (R.chance(.7)) { const kx = R.r(30, w - 30), ky = y + bh * R.r(.3, .7), s = R.r(3, 7); for (const x of [h, c]) for (let q = 3; q > 0; q--) { x.fillStyle = g(q % 2 ? 40 : 120, .5); x.beginPath(); x.ellipse(kx, ky, s * q * .8, s * q * .42, 0, 0, 7); x.fill(); } }
      for (const x of [h, c]) x.restore();
      h.fillStyle = g(10); h.fillRect(cut, y, 2.4, bh); c.fillStyle = g(40, .8); c.fillRect(cut, y, 2.4, bh);
      for (const d of [-9, 9]) for (const v of [.25, .75]) { h.fillStyle = g(230); c.fillStyle = g(70, .8); for (const x of [h, c]) { x.beginPath(); x.arc((cut + d + w) % w, y + bh * v, 1.9, 0, 7); x.fill(); } }
    }
    speck(c, w, R, 4000, .06); return 2.6;
  },
  corrugated(h, c, r, w, R) { const N = 12, s = w / N; for (let i = 0; i < N; i++) { const k = h.createLinearGradient(i * s, 0, i * s + s, 0); for (const [t, l] of [[0, 30], [.22, 60], [.36, 215], [.64, 215], [.78, 60], [1, 30]]) k.addColorStop(t, g(l)); h.fillStyle = k; h.fillRect(i * s, 0, s + 1, w); } fill(c, w, 226); for (let i = 0; i < N; i++) { c.fillStyle = g(0, .16); c.fillRect(i * s, 0, s * .24, w); } drips(c, w, R, 46, .14); blotch(c, w, R, 24, 10, 60, .12, 30, 230); fill(r, w, 190); drips(r, w, R, 30, .2); return 7; },
  steel(h, c, r, w, R) { fill(h, w, 130); blotch(h, w, R, 40, 5, 30, .08); fill(c, w, 230); drips(c, w, R, 26, .13); blotch(c, w, R, 26, 6, 44, .16, 60, 240); fill(r, w, 180); blotch(r, w, R, 40, 10, 90, .25); c.strokeStyle = g(255, .16); for (let i = 0; i < 60; i++) { c.lineWidth = R.r(.4, 1.2); const x = R.r(0, w), y = R.r(0, w); c.beginPath(); c.moveTo(x, y); c.lineTo(x + R.r(-50, 50), y + R.r(-20, 20)); c.stroke(); } speck(c, w, R, 2000, .08); return 1.2; },
  knit(h, c, r, w) {
    fill(h, w, 22); fill(c, w, 120); fill(r, w, 255); const n = 8, s = w / n;
    for (let j = -1; j <= n * 1.5; j++) for (let i = 0; i < n; i++) for (const d of [-1, 1]) for (const x of [h, c]) { x.save(); x.translate(i * s + s / 2 + d * s * .235, j * s * .6667 + s / 2); x.rotate(d * .48); const k = x.createRadialGradient(0, 0, 1, 0, 0, s * .5); k.addColorStop(0, g(255)); k.addColorStop(.55, g(x === h ? 180 : 230)); k.addColorStop(1, g(x === h ? 50 : 150)); x.fillStyle = k; x.beginPath(); x.ellipse(0, 0, s * .235, s * .47, 0, 0, 7); x.fill(); x.restore(); }
    return 3.4;
  },
  yarn(h, c, r, w, R) { const n = 20, s = w / n; for (let i = 0; i < n; i++) for (const x of [h, c]) { const lo = x === h ? 30 : 150, k = x.createLinearGradient(0, i * s, 0, i * s + s); k.addColorStop(0, g(lo)); k.addColorStop(.5, g(255)); k.addColorStop(1, g(lo)); x.fillStyle = k; x.fillRect(0, i * s, w, s + 1); x.strokeStyle = g(0, x === h ? .35 : .14); x.lineWidth = 2; for (let q = 0; q < 40; q++) { x.beginPath(); x.moveTo(q * w / 40, i * s); x.lineTo((q + 1.2) * w / 40, i * s + s); x.stroke(); } } blotch(c, w, R, 10, 40, 120, .06); fill(r, w, 255); return 3; },
  blocks(h, c, r, w, R) { fill(h, w, 60); fill(c, w, 170); fill(r, w, 240); const N = 8, C = 4; for (let j = 0; j < N; j++) for (let i = 0; i < C; i++) for (const o of [0, -w]) { const x = (i + (j % 2) * .5) * w / C + o, y = j * w / N, l = 150 + ((i * 7 + j * 13) % 5) * 5; h.fillStyle = g(l); h.fillRect(x + 1.5, y + 1.5, w / C - 3, w / N - 3); c.fillStyle = g(208 + ((i * 5 + j * 11) % 7) * 5); c.fillRect(x + 1.2, y + 1.2, w / C - 2.4, w / N - 2.4); } speck(h, w, R, 9000, .16); blotch(c, w, R, 30, 20, 120, .1); drips(c, w, R, 14, .08); return 2.2; },
  gravel(h, c, r, w, R) { fill(h, w, 60); fill(c, w, 150); fill(r, w, 240); for (let i = 0; i < 1900; i++) { const x = R.r(0, w), y = R.r(0, w), s = R.r(2, 6.5), a = R.r(0, 3), l = R.r(90, 230); wrap(w, x, y, 9, (p, q) => { for (const k of [h, c]) { k.fillStyle = g(k === h ? l : 110 + l * .6); k.beginPath(); k.ellipse(p, q, s, s * .7, a, 0, 7); k.fill(); } }); } blotch(c, w, R, 20, 40, 160, .12); return 2.2; },
  louvre(h, c, r, w, R) { const n = 8, s = w / n; for (let i = 0; i < n; i++) { const k = h.createLinearGradient(0, i * s, 0, i * s + s); k.addColorStop(0, g(20)); k.addColorStop(.25, g(40)); k.addColorStop(.35, g(230)); k.addColorStop(1, g(90)); h.fillStyle = k; h.fillRect(0, i * s, w, s + 1); const q = c.createLinearGradient(0, i * s, 0, i * s + s); q.addColorStop(0, g(24)); q.addColorStop(.28, g(60)); q.addColorStop(.38, g(240)); q.addColorStop(1, g(170)); c.fillStyle = q; c.fillRect(0, i * s, w, s + 1); } fill(r, w, 200); drips(c, w, R, 10, .1); return 4; },
  tiles(h, c, r, w, R) { fill(h, w, 40); fill(c, w, 130); fill(r, w, 90); const N = 8, s = w / N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { h.fillStyle = g(R.r(150, 170)); h.beginPath(); h.roundRect(i * s + 2, j * s + 2, s - 4, s - 4, 4); h.fill(); c.fillStyle = g(R.r(214, 250)); c.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); } blotch(c, w, R, 16, 30, 120, .1); return 2.4; },
};

let cache: { size: number; map: THREE.DataArrayTexture; nrm: THREE.DataArrayTexture } | null = null;
export function layerArrays(size: number, aniso: number) {
  if (cache && cache.size === size) return cache;
  cache?.map.dispose(); cache?.nrm.dispose();
  const n = LAYERS.length, map = new Uint8Array(size * size * 4 * n), nrm = new Uint8Array(size * size * 4 * n), S = 512;
  LAYERS.forEach((name, k) => {
    const h = canvas(S, S), c = canvas(S, S), r = canvas(S, S), R = rng(101 + k * 17), st = DRAW[name](h.getContext('2d')!, c.getContext('2d')!, r.getContext('2d')!, S, R);
    const at = (q: HTMLCanvasElement) => (size === S ? q : canvas(size, size, x => x.drawImage(q, 0, 0, size, size)));
    const C = at(c).getContext('2d')!.getImageData(0, 0, size, size).data, Q = at(r).getContext('2d')!.getImageData(0, 0, size, size).data, o = k * size * size * 4;
    // Array textures are not flipped on upload; canvases are top-down. V is flipped in the UV instead of here.
    map.set(C, o); for (let i = 3; i < C.length; i += 4) map[o + i] = Q[i - 3];
    nrm.set(normalPixels(at(h), st * size / S), o);
  });
  const mk = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => { const t = new THREE.DataArrayTexture(d, size, size, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return (cache = { size, map: mk(map, true), nrm: mk(nrm, false) });
}
