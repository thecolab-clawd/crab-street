// One small painted sheet for every particle, so the whole game's particles share one material and one draw call.
import * as THREE from 'three';
import { rng } from '../util.ts';

export const enum Spr { Glow = 0, Smoke, Smoke2, Streak, Paper, Ring, Feather, Star, Drop, Chip, Fluff, Flame, Dots, Square, Shard, Tri }
const CELL = 128, GRID = 4;

let shared: THREE.CanvasTexture | null = null;
/** Shared for the life of the page: repainting it for each match would only make garbage. */
export function atlas(): THREE.CanvasTexture {
  if (shared) return shared;
  const cv = document.createElement('canvas'); cv.width = cv.height = CELL * GRID;
  const g = cv.getContext('2d')!, r = rng(7);
  const cell = (i: number, draw: () => void) => {
    g.save(); g.beginPath(); g.rect((i % GRID) * CELL + 1, ((i / GRID) | 0) * CELL + 1, CELL - 2, CELL - 2); g.clip();
    g.translate((i % GRID + .5) * CELL, (((i / GRID) | 0) + .5) * CELL); g.scale(CELL / 2, CELL / 2); draw(); g.restore();
  };
  const blob = (x: number, y: number, rad: number, a: number, shade = 255, hard = 0) => {
    const f = g.createRadialGradient(x, y, rad * hard, x, y, rad); f.addColorStop(0, `rgba(${shade},${shade},${shade},${a})`); f.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
    g.fillStyle = f; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  };
  cell(Spr.Glow, () => { blob(0, 0, .96, .5); blob(0, 0, .5, .7); blob(0, 0, .22, 1, 255, .4); });
  for (const s of [Spr.Smoke, Spr.Smoke2]) cell(s, () => {
    // Lit from above: dark blobs low, light blobs high, so puffs have form instead of looking like fog.
    for (let i = 0; i < 26; i++) { const a = r() * 7, d = Math.sqrt(r()) * .5; blob(Math.cos(a) * d, Math.sin(a) * d + .08, .2 + r() * .22, .3, 150 + r() * 40); }
    for (let i = 0; i < 20; i++) { const a = r() * 7, d = Math.sqrt(r()) * .42; blob(Math.cos(a) * d, Math.sin(a) * d - .14, .12 + r() * .18, .34, 235 + r() * 20); }
  });
  cell(Spr.Streak, () => { g.scale(1, .16); blob(0, 0, .97, .9); blob(.3, 0, .6, 1); });
  cell(Spr.Paper, () => { g.fillStyle = '#fff'; g.fillRect(-.52, -.8, 1.04, 1.6); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(-.52, .1, 1.04, .7); });
  cell(Spr.Ring, () => { g.strokeStyle = '#fff'; g.lineWidth = .1; g.beginPath(); g.arc(0, 0, .8, 0, 7); g.stroke(); });
  cell(Spr.Feather, () => {
    g.rotate(-.35); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -.92); g.bezierCurveTo(.42, -.5, .34, .3, .03, .62); g.bezierCurveTo(-.34, .3, -.42, -.5, 0, -.92); g.fill();
    g.fillStyle = 'rgba(60,34,14,.75)'; g.beginPath(); g.moveTo(0, -.92); g.bezierCurveTo(.3, -.6, .3, -.35, 0, -.22); g.bezierCurveTo(-.3, -.35, -.3, -.6, 0, -.92); g.fill();
    g.strokeStyle = 'rgba(90,60,30,.9)'; g.lineWidth = .04; g.beginPath(); g.moveTo(0, -.8); g.lineTo(.02, .92); g.stroke();
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = .03; for (let i = 0; i < 5; i++) { const y = -.5 + i * .2, s = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(s * .4, y - .14); g.lineTo(s * .1, y + .06); g.stroke(); }
  });
  const star = (n: number, inner: number, jag = 0) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, d = (i % 2 ? inner : .95) * (1 - jag * r()); g.lineTo(Math.sin(a) * d, -Math.cos(a) * d); } g.closePath(); g.fill(); };
  cell(Spr.Star, () => { g.fillStyle = '#fff'; star(4, .14); blob(0, 0, .5, .8); });
  cell(Spr.Drop, () => { blob(0, 0, .6, .9, 235, .55); blob(-.15, -.2, .22, 1); });
  cell(Spr.Chip, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-.8, -.1); g.lineTo(.5, -.3); g.lineTo(.85, .05); g.lineTo(-.4, .28); g.fill(); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-.6, 0, 1.2, .1); });
  cell(Spr.Fluff, () => { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = .045; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc((r() - .5) * .6, (r() - .5) * .6, .15 + r() * .3, r() * 7, r() * 7); g.stroke(); } blob(0, 0, .5, .45); });
  cell(Spr.Flame, () => { for (let i = 0; i < 22; i++) { const h = r(); blob((r() - .5) * .75 * (1 - h), .5 - h * 1.2, .34 * (1 - h * .7), .42, 180 + r() * 75); } blob(0, .3, .4, .8); });
  // The interface is halftone print; impacts borrow the same dots so the pitch and the posters feel related.
  cell(Spr.Dots, () => { g.fillStyle = '#fff'; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const px = (x + (y & 1) * .5) * .15, py = y * .15, d = Math.hypot(px, py); if (d < .92) { g.beginPath(); g.arc(px, py, .078 * (1 - d * .85), 0, 7); g.fill(); } } });
  cell(Spr.Square, () => { g.fillStyle = '#fff'; g.fillRect(-.6, -.6, 1.2, 1.2); });
  cell(Spr.Shard, () => { g.fillStyle = '#fff'; star(9, .5, .3); });
  cell(Spr.Tri, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -.8); g.lineTo(.75, .6); g.lineTo(-.75, .6); g.fill(); });
  shared = new THREE.CanvasTexture(cv); shared.colorSpace = THREE.NoColorSpace; shared.premultiplyAlpha = false; shared.anisotropy = 2;
  return shared;
}
