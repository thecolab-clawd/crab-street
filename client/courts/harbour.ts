// What lies past the edge of the Wharf: water, moored boats, the old timber jetty, a hill, a township and the strait.
// The gameplay lens only sees 7 to 14 degrees below the horizon, so the jetty, boats and sun path sit in that band.
import * as THREE from 'three';
import type { Stage } from '../render/stage.ts';
import { Batch, em, sf, type BakeLight, type UberSet } from '../render/uber.ts';
import { createSky, type SkyOpts } from '../render/sky.ts';
import { createSea } from '../render/sea.ts';
import { createLand } from '../render/land.ts';
import type { Halo } from '../render/air.ts';
import { LAYER_NOMIRROR, LAYER_SEA, type Rng } from '../render/util.ts';
import { DARK, GALV } from './props.ts';
import { boat, pot, type Perch } from './boats.ts';

export const SEA_Y = -2;
const DRY = sf('planks', '#8d8374', .95), WET = sf('planks', '#211f1b', .22), WEED = sf('gravel', '#3a4426', .7);
/** Timber pile: bleached above, weed and mussels round the tide line, black below it. */
export function pile(b: Batch, x: number, z: number, top: number, r = .19, seg = 9) { b.cyl(WET, r * 1.05, r * 1.03, 4.4, x, SEA_Y - 3.7, z, seg); b.cyl(WEED, r * 1.16, r * 1.08, .3, x, SEA_Y + .16, z, seg); b.cyl(DRY, r, r * .94, top - SEA_Y - .55, x, SEA_Y + .55, z, seg); b.cyl(sf('steel', '#6b7078', .6, .4), r * 1.0, r * .2, .05, x, top, z, seg); }

export function harbour(night: boolean, stage: Stage, mats: UberSet, L: BakeLight[], R: Rng, names: number[][], perch: Perch[], halos: Halo[]) {
  const p = stage.preset, low = p.detail === 0, root = new THREE.Group(), W = '#ffbf6a';
  const o: SkyOpts = night
    ? { zenith: '#040a1a', mid: '#0c2140', horizon: '#23455e', away: '#14283f', ground: '#040910', sun: new THREE.Vector3(.42, .5, -.75), sunColor: '#c8dcff', sunI: 1.6, glow: '#2c5670', glowI: .12, stars: 1, aurora: 1, cloud: { cover: .2, cirrus: .12, lit: '#31465f', dark: '#0b1626', base: 1.8, seed: 3.1 } }
    : { zenith: '#2b5c93', mid: '#83a7ba', horizon: '#ffc583', away: '#bfb2b4', ground: '#4a4a4c', sun: new THREE.Vector3(-.25, .1, -.963), sunColor: '#ffd096', sunI: 16, glow: '#ff9a48', glowI: .8, stars: 0, aurora: 0, cloud: { cover: .6, cirrus: .45, lit: '#ffc68c', dark: '#6d7288', base: 1.7, seed: 1.3 } };
  const sky = createSky(o, stage.renderer, p.detail > 1 ? 4096 : p.detail ? 2048 : 1024, .99993); root.add(sky.mesh);

  // ---- things standing in the water, all of which it reflects
  const b = new Batch(), JZ = -37, JX0 = -34, JX1 = 78, deck = -.25; for (let x = JX0; x <= JX1; x += 3.6) { for (const z of [-1.7, 1.7]) pile(b, x, JZ + z, z > 0 ? deck + .75 : deck, .2, low ? 6 : 9); b.box(DRY, .28, .3, 4.4, x, deck - .42, JZ); b.bar(DRY, .07, [x, SEA_Y + .3, JZ - 1.7], [x, deck - .35, JZ + 1.7], 5); b.bar(DRY, .07, [x, SEA_Y + .3, JZ + 1.7], [x, deck - .35, JZ - 1.7], 5); }
  b.box(DRY, JX1 - JX0 + 1, .12, 4, (JX0 + JX1) / 2, deck - .12, JZ); for (const z of [-1.95, 1.95]) b.box(DRY, JX1 - JX0 + 1, .26, .16, (JX0 + JX1) / 2, deck - .3, JZ + z); for (const y of [.5, .95]) b.bar(DRY, .045, [JX0, deck + y, JZ - 1.8], [JX1, deck + y, JZ - 1.8], 5); for (let x = JX0; x <= JX1; x += 1.8) b.box(DRY, .09, 1, .09, x, deck, JZ - 1.8);
  for (let x = JX0 + 7; x < JX1; x += 14.4) { b.cyl(GALV, .07, .05, 4.6, x, deck, JZ - 1.6, 7); b.bar(GALV, .035, [x, deck + 4.55, JZ - 1.6], [x, deck + 4.7, JZ - .6], 5); b.box(DARK, .2, .08, .5, x, deck + 4.62, JZ - .45); b.box(em(night ? '#ffd9a0' : '#d8d2c0', night ? 14 : .1), .14, .02, .36, x, deck + 4.6, JZ - .45); if (night) halos.push({ p: [x, deck + 4.6, JZ - .4], c: '#ffc070', s: 1.3, i: .5 }); perch.push({ x, y: deck + 4.8, z: JZ - 1.6 }); }
  b.at(24, deck, JZ - .1, 0, () => { const S = sf('planks', '#a8503c', .85), T = sf('planks', '#e4dac2', .8); b.box(S, 8, 2.7, 3, 0, 0, 0); for (const s of [-1, 1]) b.box(sf('corrugated', '#8b9092', .5, .4), 8.7, .08, 1.95, 0, 3.02, s * .84, 0, s * .5); b.geo(S, new THREE.CylinderGeometry(1.5, 1.5, 8, 3).rotateX(0).rotateZ(Math.PI / 2).scale(1, .5, 1), 0, 2.7, 0); b.box(sf('steel', '#24302f', .6), 1.7, 2.1, .06, -1.6, 0, 1.5); for (const x of [1.2, 2.8]) { b.box(T, 1, 1.1, .07, x, 1, 1.5); b.box(night ? em(W, 2) : sf('steel', '#22323a', .1, .5), .8, .9, .09, x, 1.1, 1.5); } for (const x of [-4, 4]) for (const z of [-1.5, 1.5]) b.box(T, .14, 2.8, .14, x, 0, z); });
  b.at(-20, deck, JZ - .2, 0, () => { b.box(sf('corrugated', '#5f7f78', .6, .3), 4.4, 2.3, 2.6); b.box(sf('corrugated', '#7a4a3c', .6, .3), 4.9, .1, 3.1, 0, 2.32, 0, 0, .08); b.box(DARK, 1, 1.9, .06, .8, 0, 1.31); });
  for (let i = 0; i < (low ? 6 : 16); i++) { b.push(-12 + (i % 8) * .84 + (i > 7 ? 46 : 0), deck + (i % 2) * .43, JZ + .9, R.r(-.1, .1)); pot(b, ['#d2622c', '#2f7f78', '#c9a53a'][i % 3]); b.pop(); }
  // channel beacon and a swing mooring: small known sizes out in the empty water
  b.at(-13, SEA_Y, -64, 0, () => { b.cyl(sf('concrete', '#6d6a62', .9), .9, .8, 1.4, 0, -.6, 0, 10); b.cyl(sf('steel', '#c43a2a', .5, .2), .16, .12, 4, 0, .8, 0, 8); b.cyl(sf('steel', '#c43a2a', .5, .2), .55, .55, .8, 0, 4, 0, 10); b.ball(em('#ff3a20', night ? 14 : .5, night ? 2 : 0), .14, 0, 5, 0, 8); }); if (night) halos.push({ p: [-13, 3, -64], c: '#ff3a20', s: 2, i: .5, ch: 2 });
  b.ball(sf('plain', '#ff6a24', .45), .34, 9.4, SEA_Y + .12, -28.6, 12); b.torus(DARK, .1, .025, 9.4, SEA_Y + .52, -28.6, 0, 0, 5, 10);
  const still = b.build(mats, L); root.add(still);

  // ---- boats: two on our side with open water between them, the rest along the jetty
  const boats: { g: THREE.Object3D; k: number; m: number; foam: [number, number, number, number] }[] = [], mk = (x: number, z: number, ry: number, B: Omit<Parameters<typeof boat>[1], 'night' | 'R'>, k: number) => { const q = new Batch(), l = B.L ?? 9; boat(q, { ...B, night, R }); const g = q.build(mats, L.map(i => ({ ...i, p: [i.p[0] - x, i.p[1] + 2.6, i.p[2] - z] as [number, number, number] }))); g.position.set(x, SEA_Y, z); g.rotation.order = 'YXZ'; g.rotation.y = ry; root.add(g); boats.push({ g, k, m: 9 / l, foam: [x, z, ry, l] }); if (night) halos.push({ p: [x + Math.cos(ry) * l * .1, SEA_Y + l * .1 + 1.1, z - Math.sin(ry) * l * .1], c: W, s: 1.5, i: .16 }); };
  mk(-10.2, -17.2, .05, { hull: '#1d4f74', trim: '#d9772c', cabin: '#efe7d4', L: 11, name: names[0] }, 1); mk(13.4, -18, Math.PI - .1, { hull: '#a5301f', trim: '#efe5cc', cabin: '#e9dfc6', L: 10, name: names[1] }, 2.6); mk(4.2, -29.4, .42, { hull: '#e9e1cd', trim: '#1f6a6c', cabin: '#dfe6df', L: 7.5, name: names[2] }, 4.1);
  if (!low) { mk(-11, JZ + 4.4, Math.PI + .03, { hull: '#24463a', trim: '#e0b040', cabin: '#efe7d4', L: 10 }, 5.5); mk(17, JZ + 4.2, .04, { hull: '#e4dcc8', trim: '#b8402c', cabin: '#e6e4da', L: 9 }, 3.3); mk(31, JZ + 4.5, Math.PI, { hull: '#23323f', trim: '#d9d2c0', cabin: '#e9e2d0', L: 12 }, .7); mk(38, -24, 1.9, { hull: '#2f6f8a', trim: '#f0e8d4', cabin: '#e9dfc6', L: 8 }, 2.1); }
  const wet: THREE.Object3D[] = [still, ...boats.map(q => q.g)];

  // ---- land. Behind it all the far shore of the strait, thirty kilometres off and nearly gone.
  const land = createLand(sky, {
    sea: SEA_Y, low, haze: night ? 15000 : 9000, grass: night ? '#5d6048' : '#8a7d4a', bushC: '#1f2f1a', rock: '#6f675c', sunCol: night ? '#a8c0ff' : '#ffb070', sunI: night ? .1 : 3.4, amb: night ? '#22385c' : '#9db4cc', ambI: night ? .5 : .85,
    ranges: [
      { az: [-80, 84], r: [27000, 40000], h: [[0, 420], [.14, 700], [.27, 480], [.4, 900], [.52, 620], [.63, 980], [.76, 560], [.9, 760], [1, 300]], rough: .5, seed: 4, bush: .6, cols: 420, rows: 12 },
      { az: [-78, -21], r: [1250, 3300], h: [[0, 90], [.2, 210], [.42, 262], [.6, 168], [.78, 74], [1, 14]], rough: .42, seed: 1, bush: .62, cols: 520, rows: 60 },
      { az: [7, 86], r: [980, 2600], h: [[0, 5], [.12, 16], [.35, 34], [.55, 62], [.75, 48], [1, 80]], rough: .4, seed: 2, bush: .42, cols: 560, rows: 44 },
      { az: [-9, 3], r: [5200, 6000], h: [[0, 6], [.5, 20], [1, 5]], rough: .3, seed: 6, bush: .3, cols: 60, rows: 8 },
      { az: [104, 262], r: [900, 2600], h: [[0, 60], [.3, 44], [.6, 84], [1, 120]], rough: .4, seed: 3, bush: .5, cols: 360, rows: 26 },
    ], trees: [{ range: 1, az: [-74, -24], n: 620, up: .26 }, { range: 2, az: [9.5, 82], n: 900, up: .36 }, { range: 4, az: [108, 258], n: 300, up: .3 }, { range: 2, az: [14, 82], n: 230, up: 0, ridge: true }], town: { range: 2, az: [15, 60], n: 110, lit: night ? .75 : 0 },
  }); root.add(land.root); land.root.children.forEach(q => q.layers.set(LAYER_NOMIRROR));
  if (night) { for (const q of land.lights) halos.push({ p: q, c: R.chance(.75) ? '#ffbe70' : '#dfe8ff', s: R.r(5, 9), i: R.r(.3, .7) }); }

  const lamps: { p: [number, number, number]; c: string; i: number }[] = night ? [{ p: [14, 3, -11], c: W, i: 3 }, { p: [-17, 9, -9], c: '#dfe9ff', i: 9 }, { p: [17, 9, -9], c: '#dfe9ff', i: 9 }, { p: [1.6, 4.3, JZ - .4], c: W, i: 5 }, { p: [16, 4.3, JZ - .4], c: W, i: 5 }, { p: [-12.6, 4.3, JZ - .4], c: W, i: 5 }] : [];
  const sea = createSea(sky, { y: SEA_Y, deep: night ? '#020a12' : '#0f3840', shallow: night ? '#06202a' : '#2a625c', wind: .125, swell: .13, seg: low ? 40 : 150, haze: night ? 9000 : 7000, lamps, mirror: p.mirror ? .5 : 0, foam: x => {
    x.fillStyle = x.strokeStyle = '#fff'; const dot = (X: number, z: number, r: number) => { x.beginPath(); x.arc(X, z, r, 0, 7); x.fill(); }; for (let X = -26; X <= 26; X += 3.25) dot(X, -13.6, .62); for (const s of [-1, 1]) for (let z = -12; z < 16; z += 3.4) dot(s * 27.1, z, .6); for (let X = JX0; X <= JX1; X += 3.6) for (const z of [-1.7, 1.7]) dot(X, JZ + z, .55); dot(-13, -64, 1.7); dot(9.4, -28.6, .55);
    x.lineWidth = .8; for (const { foam: [X, z, ry, l] } of boats) { x.save(); x.translate(X, z); x.rotate(-ry); x.beginPath(); x.moveTo(l * .56, 0); x.quadraticCurveTo(l * .3, l * .19, -l * .5, l * .15); x.lineTo(-l * .5, -l * .15); x.quadraticCurveTo(l * .3, -l * .19, l * .56, 0); x.stroke(); x.restore(); }
  } }); root.add(sea.mesh); sea.mesh.layers.set(LAYER_NOMIRROR);
  return {
    root, sky, sea, wet,
    /** Lights and floating things must be on the water's own layer to be seen in it. */ mark(all: THREE.Object3D) { for (const w of wet) w.traverse(q => q.layers.enable(LAYER_SEA)); all.traverse(q => { if ((q as THREE.Light).isLight) q.layers.enable(LAYER_SEA); }); },
    tick(t: number) { for (const q of boats) { const f = q.m; q.g.position.y = SEA_Y + Math.sin(t * .8 * f + q.k) * .07 / f; q.g.rotation.x = Math.sin(t * 1.05 * f + q.k * 2) * .03 * f; q.g.rotation.z = Math.sin(t * .7 * f + q.k) * .014 * f; } },
    dispose() { sky.dispose(); sea.dispose(); land.dispose(); },
  };
}
