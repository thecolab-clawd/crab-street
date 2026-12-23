// Painted things: wall murals, posters, signs and floor art, all drawn with canvas into one atlas per court.
import { DISPLAY, canvas, rng, type Ctx, type Rng } from '../render/util.ts';
import { PERIMETER, ROWS } from './pitch.ts';
import { PAINT } from '../render/floor.ts';

/** Shelf-packed atlas. The first 7/16 of the height is the wall strip; the rest is free for posters and signs. */
export class Atlas {
  c: HTMLCanvasElement; x: Ctx; k: number; mural: { v1: number; rowH: number }; private sx = 0; private sy: number; private sh = 0; W = 4096; H = 2048; rowPx = 224;
  constructor(low: boolean) { this.k = low ? .5 : 1; this.c = canvas(this.W * this.k, this.H * this.k); this.x = this.c.getContext('2d')!; this.x.scale(this.k, this.k); this.sy = this.rowPx * ROWS + 8; this.mural = { v1: 1, rowH: this.rowPx / this.H }; }
  /** Paint the whole perimeter in metres: x runs along the wall from the far-left corner, y is down from the cap. */
  strip(draw: (c: Ctx) => void) {
    const row = PERIMETER / ROWS, x = this.x, px = this.W / row;
    for (let r = 0; r < ROWS; r++) { x.save(); x.beginPath(); x.rect(0, r * this.rowPx, this.W, this.rowPx); x.clip(); x.translate(-r * this.W, r * this.rowPx); x.scale(px, this.rowPx / 1.14); draw(x); x.restore(); }
  }
  cell(w: number, h: number, draw: (c: Ctx, w: number, h: number) => void) {
    if (this.sx + w + 6 > this.W) { this.sx = 0; this.sy += this.sh + 6; this.sh = 0; } if (this.sy + h > this.H) throw new Error('atlas full');
    const X = this.sx, Y = this.sy, x = this.x; this.sx += w + 6; this.sh = Math.max(this.sh, h); x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, w, h); x.clip(); draw(x, w, h); x.restore();
    return [(X + 1) / this.W, 1 - (Y + h - 1) / this.H, (X + w - 1) / this.W, 1 - (Y + 1) / this.H];
  }
}
export function text(x: Ctx, s: string, cx: number, cy: number, h: number, maxW: number, fill: string, o: { stroke?: string; lw?: number; align?: CanvasTextAlign; font?: string } = {}) {
  x.save(); x.font = `${h}px ${o.font ?? DISPLAY}`; x.textAlign = o.align ?? 'center'; x.textBaseline = 'middle'; const w = x.measureText(s).width; x.translate(cx, cy); if (w > maxW) x.scale(maxW / w, 1); if (o.stroke) { x.strokeStyle = o.stroke; x.lineWidth = o.lw ?? h * .12; x.lineJoin = 'round'; x.strokeText(s, 0, h * .04); } x.fillStyle = fill; x.fillText(s, 0, h * .04); x.restore();
}
/** Canvas font sizes below 1px are unreliable, so metre-space lettering is drawn in centimetres. */
export function textM(x: Ctx, s: string, cx: number, cy: number, h: number, maxW: number, fill: string, o: { stroke?: string; lw?: number } = {}) { x.save(); x.scale(.01, .01); text(x, s, cx * 100, cy * 100, h * 100, maxW * 100, fill, { ...o, lw: o.lw ? o.lw * 100 : undefined }); x.restore(); }
export function crab(x: Ctx, cx: number, cy: number, s: number, fill: string, eye = '#111') {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = x.strokeStyle = fill; x.lineCap = x.lineJoin = 'round';
  x.beginPath(); x.ellipse(0, .1, .52, .36, 0, 0, 7); x.fill(); x.lineWidth = .09;
  for (const d of [-1, 1]) { for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(d * .4, .15 + i * .1); x.lineTo(d * (.72 + i * .02), .12 + i * .17); x.lineTo(d * (.84 - i * .08), .36 + i * .16); x.stroke(); } x.beginPath(); x.moveTo(d * .42, -.05); x.lineTo(d * .72, -.26); x.stroke(); x.save(); x.translate(d * .8, -.48); x.rotate(d * .3); x.beginPath(); x.moveTo(-.02, .26); x.bezierCurveTo(-.32, .1, -.26, -.26, -.06, -.34); x.lineTo(-.02, -.06); x.lineTo(.1, -.36); x.bezierCurveTo(.32, -.2, .26, .14, -.02, .26); x.fill(); x.restore(); x.beginPath(); x.moveTo(d * .16, -.18); x.lineTo(d * .18, -.4); x.stroke(); x.beginPath(); x.arc(d * .18, -.44, .1, 0, 7); x.fill(); x.save(); x.fillStyle = eye; x.beginPath(); x.arc(d * .18, -.45, .045, 0, 7); x.fill(); x.restore(); }
  x.strokeStyle = eye; x.lineWidth = .045; x.beginPath(); x.arc(0, .08, .2, .4, 2.74); x.stroke(); x.restore();
}
export function halftone(x: Ctx, X: number, Y: number, w: number, h: number, step: number, color: string, f: (u: number, v: number) => number) { x.fillStyle = color; x.beginPath(); for (let j = 0; j * step <= h; j++) for (let i = 0; i * step <= w; i++) { const px = (i + (j % 2) * .5) * step, py = j * step, r = f(px / w, py / h) * step * .72; if (r > .02 * step) { x.moveTo(X + px + r, Y + py); x.arc(X + px, Y + py, r, 0, 7); } } x.fill(); }
export const splat = (x: Ctx, R: Rng, cx: number, cy: number, r: number, c: string) => { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 26; i++) { const a = R.r(0, 6.3), d = r * R() * 1.5, s = r * R.r(.05, .3) * (1.4 - d / r / 1.5); x.moveTo(cx + Math.cos(a) * d + s, cy + Math.sin(a) * d); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, s, 0, 7); } x.fill(); x.beginPath(); x.arc(cx, cy, r * .55, 0, 7); x.fill(); };
/** Sprayed lettering: fat outline, offset block shadow, two-tone fill, shine. Metres. */
export function piece(x: Ctx, R: Rng, s: string, cx: number, w: number, hue: [string, string, string, string]) {
  const [a, b, line, glow] = hue; x.save(); x.scale(.01, .01); const W = w * 100, X = cx * 100, H = 88, n = s.length, cw = W / n; x.font = `${H}px ${DISPLAY}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.fillStyle = glow; for (let i = 0; i < 40; i++) { x.globalAlpha = .5; x.beginPath(); x.arc(X + R.r(-W / 2, W / 2) * 1.05, 57 + R.r(-38, 38), R.r(8, 26), 0, 7); x.fill(); } x.globalAlpha = 1;
  const L = [...s].map((ch, i) => ({ ch, x: X - W / 2 + (i + .5) * cw, y: 58 + R.r(-5, 5), r: R.r(-.1, .1), k: cw / Math.max(20, x.measureText(ch).width) * 1.06 })); const each = (f: (ch: string) => void, dx = 0, dy = 0) => L.forEach(l => { x.save(); x.translate(l.x + dx, l.y + dy); x.rotate(l.r); x.scale(l.k, 1); f(l.ch); x.restore(); });
  x.strokeStyle = line; x.lineWidth = 17; for (let d = 9; d >= 0; d -= 1.5) each(c => x.strokeText(c, 0, 0), d, d * .8); x.strokeStyle = '#fff6e6'; x.lineWidth = 22; x.globalCompositeOperation = 'source-over'; each(c => x.strokeText(c, 0, 0)); x.strokeStyle = line; x.lineWidth = 14; each(c => x.strokeText(c, 0, 0));
  const g = x.createLinearGradient(0, 15, 0, 100); g.addColorStop(0, a); g.addColorStop(.5, a); g.addColorStop(.56, b); g.addColorStop(1, b); x.fillStyle = g; each(c => x.fillText(c, 0, 0)); x.fillStyle = 'rgba(255,255,255,.75)'; L.forEach(l => { x.beginPath(); x.ellipse(l.x - cw * .2, l.y - 27, 4, 2.2, -.6, 0, 7); x.fill(); }); x.restore();
}
/** Everything a wall collects after a few winters: grime, scuffs from the ball, drips and tags. */
export function weather(x: Ctx, R: Rng, len: number, tag: string[], /** Lettering that has to stay readable: centre and width of each, metres. Nobody tags over a good piece. */ keep: readonly (readonly [number, number])[] = []) {
  const over = (a: number, b: number) => keep.some(([c, w]) => b > c - w / 2 - .1 && a < c + w / 2 + .1);
  const g = x.createLinearGradient(0, .55, 0, 1.14); g.addColorStop(0, 'rgba(18,14,12,0)'); g.addColorStop(1, 'rgba(18,14,12,.62)'); x.fillStyle = g; x.fillRect(0, 0, len, 1.14);
  for (let i = 0; i < len * 5; i++) { const px = R.r(0, len), y = R.r(0, .5), l = R.r(.15, .8), k = x.createLinearGradient(0, y, 0, y + l); k.addColorStop(0, 'rgba(10,8,10,.3)'); k.addColorStop(1, 'rgba(10,8,10,0)'); x.fillStyle = k; x.fillRect(px, y, R.r(.01, .06), l); }
  x.lineWidth = .012; for (let i = 0; i < len * 1.6; i++) { x.strokeStyle = `rgba(20,18,18,${R.r(.12, .4)})`; const px = R.r(0, len), y = R.r(.2, 1.05), a = R.r(0, 6.3); if (over(px - .1, px + .1)) x.strokeStyle = 'rgba(20,18,18,.1)'; x.beginPath(); x.arc(px, y, .11, a, a + R.r(1, 4)); x.stroke(); }
  for (let i = 0; i < len * 2; i++) { x.fillStyle = `rgba(${R.chance(.5) ? '225,215,200' : '30,26,26'},${R.r(.1, .45)})`; x.beginPath(); const px = R.r(0, len), y = R.r(0, 1.1), s = R.r(.01, .07) * (over(px, px) ? .4 : 1); for (let k = 0; k < 6; k++) x.lineTo(px + Math.cos(k) * s * R.r(.4, 1.4), y + Math.sin(k) * s * R.r(.4, 1.4)); x.fill(); }
  x.save(); x.scale(.01, .01); for (let i = 0; i < len / 5; i++) { const s = R.pick(tag), h = R.r(16, 30), y = R.r(30, 95), ink = R.pick(['15,15,20', '240,240,235', '15,15,20']), turn = R.r(-.25, .15); x.font = `italic ${h}px "Covered By Your Grace", "Comic Sans MS", cursive`; const w = x.measureText(s).width / 100; let px = R.r(0, len - w), k = 0; while (over(px - .1, px + w + .1) && k++ < 12) px = R.r(0, len - w); if (k > 12) continue; x.save(); x.translate(px * 100, y); x.rotate(turn); x.fillStyle = `rgba(${ink},.7)`; x.fillText(s, 0, 0); x.restore(); } x.restore();
}
export interface PosterSpec { t: string[]; bg: string; ink: string; spot: string; art: 'crab' | 'ball' | 'dave' | 'sun' | 'boot' | 'jandal' | 'none' }
export function face(x: Ctx, cx: number, cy: number, s: number, o: { skin: string; hair: string; coat: string; mo?: boolean; hat?: string; beard?: boolean; glasses?: boolean }) {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = o.coat; x.beginPath(); x.moveTo(-.95, 1.25); x.quadraticCurveTo(-.9, .55, -.3, .5); x.lineTo(.3, .5); x.quadraticCurveTo(.9, .55, .95, 1.25); x.fill(); x.fillStyle = '#efe7d6'; x.beginPath(); x.moveTo(-.2, .48); x.lineTo(.2, .48); x.lineTo(0, 1.1); x.fill(); x.fillStyle = '#1a1416'; for (const d of [-1, 1]) { x.beginPath(); x.moveTo(0, .66); x.lineTo(d * .2, .56); x.lineTo(d * .2, .78); x.fill(); }
  x.fillStyle = o.skin; x.fillRect(-.16, .25, .32, .35); x.beginPath(); x.ellipse(0, -.05, .4, .5, 0, 0, 7); x.fill(); for (const d of [-1, 1]) { x.beginPath(); x.arc(d * .4, -.02, .09, 0, 7); x.fill(); }
  x.fillStyle = o.hair; x.beginPath(); x.ellipse(0, -.3, .43, .3, 0, 3.14, 6.28); x.lineTo(.42, -.12); x.quadraticCurveTo(.3, -.34, 0, -.32); x.quadraticCurveTo(-.3, -.34, -.42, -.12); x.fill(); if (o.beard) { x.beginPath(); x.ellipse(0, .22, .39, .34, 0, 0, 3.14); x.fill(); }
  x.fillStyle = '#15100f'; for (const d of [-1, 1]) { x.beginPath(); x.arc(d * .15, -.05, .04, 0, 7); x.fill(); x.fillRect(d * .15 - .09, -.18, .18, .035); } x.fillStyle = 'rgba(90,30,10,.35)'; x.beginPath(); x.ellipse(0, .06, .07, .1, 0, 0, 7); x.fill();
  if (o.mo) { x.fillStyle = o.hair; for (const d of [-1, 1]) { x.beginPath(); x.moveTo(0, .15); x.quadraticCurveTo(d * .2, .1, d * .34, .24); x.quadraticCurveTo(d * .18, .3, 0, .22); x.fill(); } } else { x.strokeStyle = '#5b2418'; x.lineWidth = .03; x.beginPath(); x.arc(0, .16, .13, .3, 2.84); x.stroke(); }
  if (o.glasses) { x.strokeStyle = '#15100f'; x.lineWidth = .035; for (const d of [-1, 1]) { x.beginPath(); x.arc(d * .15, -.04, .11, 0, 7); x.stroke(); } } if (o.hat) { x.fillStyle = o.hat; x.beginPath(); x.ellipse(0, -.36, .5, .09, 0, 0, 7); x.fill(); x.beginPath(); x.roundRect(-.3, -.82, .6, .46, .1); x.fill(); } x.restore();
}
export function poster(a: Atlas, R: Rng, p: PosterSpec, w = 236, h = 336) {
  return a.cell(w, h, (x) => {
    x.fillStyle = p.bg; x.fillRect(0, 0, w, h); halftone(x, 0, h * .12, w, h * .6, 9, p.spot, (u, v) => Math.max(0, 1 - Math.hypot(u - .5, v - .5) * 1.9)); x.save(); x.translate(2, 2); x.globalAlpha = .9;
    if (p.art === 'crab') crab(x, w / 2, h * .43, w * .4, p.ink, p.bg); else if (p.art === 'dave') face(x, w / 2, h * .4, w * .34, { skin: p.bg, hair: p.ink, coat: p.ink, mo: true }); else if (p.art === 'ball') { x.fillStyle = p.ink; x.beginPath(); x.arc(w / 2, h * .42, w * .28, 0, 7); x.fill(); x.fillStyle = p.bg; for (let i = 0; i < 5; i++) { const t = i * 1.257; x.beginPath(); x.arc(w / 2 + Math.cos(t) * w * .2, h * .42 + Math.sin(t) * w * .2, w * .055, 0, 7); x.fill(); } } else if (p.art === 'sun') { x.fillStyle = p.ink; for (let i = 0; i < 18; i++) { x.beginPath(); x.moveTo(w / 2, h * .45); x.arc(w / 2, h * .45, w * .6, i * .349, i * .349 + .17); x.fill(); } } else if (p.art !== 'none') { x.fillStyle = p.ink; x.beginPath(); if (p.art === 'boot') { x.roundRect(w * .38, h * .22, w * .22, h * .3, 8); x.roundRect(w * .38, h * .46, w * .38, h * .12, 16); } else { x.ellipse(w * .5, h * .42, w * .13, h * .2, .35, 0, 7); } x.fill(); if (p.art === 'jandal') { x.strokeStyle = p.bg; x.lineWidth = 9; x.beginPath(); x.moveTo(w * .4, h * .44); x.lineTo(w * .54, h * .33); x.lineTo(w * .6, h * .46); x.stroke(); } } x.restore();
    text(x, p.t[0], w / 2, h * .1, h * .15, w * .92, p.ink); text(x, p.t[1], w / 2, h * .79, h * .16, w * .92, p.ink); if (p.t[2]) { x.fillStyle = p.ink; x.fillRect(0, h * .885, w, h * .09); text(x, p.t[2], w / 2, h * .93, h * .06, w * .9, p.bg); }
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1.4; for (const q of [.33, .67]) { x.beginPath(); x.moveTo(0, h * q); x.lineTo(w, h * q + 2); x.stroke(); } for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(${R.chance(.5) ? '255,250,240' : '30,20,20'},${R.r(.05, .3)})`; x.fillRect(R.r(0, w), R.r(0, h), R.r(1, 24), R.r(.5, 2)); }
    // Torn corner: real holes, cut by the shader's alpha test.
    x.globalCompositeOperation = 'destination-out'; const k = R.i(4), cx = k & 1 ? w : 0, cy = k & 2 ? h : 0; x.beginPath(); x.moveTo(cx, cy); for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2, r = R.r(14, 46); x.lineTo(cx + (cx ? -1 : 1) * Math.cos(t) * r, cy + (cy ? -1 : 1) * Math.sin(t) * r); } x.fill();
  });
}
export const POSTERS: PosterSpec[] = [
  { t: ['3 V 3', 'TONIGHT', 'BRING A BALL. BRING TWO.'], bg: '#efe3c8', ink: '#15171c', spot: '#ff5a2c', art: 'ball' }, { t: ['KEEPER', 'WANTED', 'MUST ENJOY TEA'], bg: '#ff6a3a', ink: '#17130f', spot: '#ffd9a0', art: 'dave' },
  { t: ['LOST', 'ONE JANDAL', 'LEFT FOOT. SENTIMENTAL.'], bg: '#f3efe2', ink: '#1a1a1e', spot: '#19b3a6', art: 'jandal' }, { t: ['SOGGY CHIPS', 'FAREWELL', 'TOUR NUMBER NINE'], bg: '#19a89c', ink: '#101418', spot: '#f5e9c8', art: 'sun' },
  { t: ['YEAH', 'NAH FEST', 'WEATHER PERMITTING'], bg: '#17181d', ink: '#f3e6c6', spot: '#ff3d7f', art: 'crab' }, { t: ['GUMBOOT', 'GALA', 'DANCING OPTIONAL'], bg: '#f2c230', ink: '#1b1712', spot: '#e8542c', art: 'boot' },
  { t: ['CRAB', 'STREET', 'NO REFS. NO WORRIES.'], bg: '#e8432a', ink: '#f6ead0', spot: '#8f1d12', art: 'crab' }, { t: ['SORRY', 'IN ADVANCE', 'DAVE, LIVE, SOLO'], bg: '#e9dcc0', ink: '#22201e', spot: '#e4477c', art: 'dave' },
];
/** Floor art in metres, centred on the spot, z down the canvas. */
export function floorArt(low: boolean, draw: (c: Ctx) => void) { const w = low ? 2048 : 4096; return canvas(w, w * PAINT.h / PAINT.w, x => { x.scale(w / PAINT.w, w / PAINT.w); x.translate(PAINT.w / 2, PAINT.h / 2); draw(x); }); }
/** Overspray and missed patches, so a painted slab never looks like vinyl. */
export function rollerEdges(x: Ctx, R: Rng, n: number) { x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.globalAlpha = R.r(.1, .5); x.save(); x.translate(R.r(-15, 15), R.r(-8.5, 8.5)); x.rotate(R.r(-.1, .1) + (R.chance(.5) ? 1.57 : 0)); x.fillRect(0, 0, R.r(.3, 2.2), R.r(.02, .1)); x.restore(); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
export const rand = rng;
