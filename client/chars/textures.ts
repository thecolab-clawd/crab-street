// Generated textures shared by every character: tiling surface detail, and an atlas of shirt numbers and crests.
import * as THREE from 'three';

const N = 128;
export const DETAIL = { knit: 0, rib: 1, denim: 2, fuzz: 3, leather: 4, skin: 5, nylon: 6, strand: 7, chunky: 8, shell: 9, coil: 10, mesh: 11, fleece: 12 } as const;
const wrap = (v: number, n: number) => ((v % n) + n) % n;
const hash = (x: number, y: number, s: number) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
/** Tiling value noise; f cells across the tile. */
const vn = (u: number, v: number, fx: number, fy: number, s: number) => { const x = u * fx, y = v * fy, X = Math.floor(x), Y = Math.floor(y), q = (t: number) => t * t * (3 - 2 * t), a = q(x - X), b = q(y - Y), h = (i: number, j: number) => hash(wrap(X + i, fx), wrap(Y + j, fy), s); return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b; };
const fbm = (u: number, v: number, f: number, s: number) => vn(u, v, f, f, s) * 0.55 + vn(u, v, f * 2, f * 2, s + 1) * 0.3 + vn(u, v, f * 4, f * 4, s + 2) * 0.15;
const cells = (u: number, v: number, f: number, s: number) => { let a = 9, b = 9; const X = Math.floor(u * f), Y = Math.floor(v * f); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const cx = X + i + hash(wrap(X + i, f), wrap(Y + j, f), s), cy = Y + j + hash(wrap(X + i, f), wrap(Y + j, f), s + 9), d = Math.hypot(u * f - cx, v * f - cy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; };
const knit = (u: number, v: number, c: number, r: number) => { const x = u * c, y = v * r, fx = x - Math.floor(x) - 0.5, leg = Math.abs(fx) * 2, yy = y + leg * 0.55; return Math.pow(Math.max(0, Math.sin(Math.PI * leg)), 0.6) * (0.62 + 0.38 * Math.sin((yy - Math.floor(yy)) * Math.PI)); };
const LAYERS: ((u: number, v: number) => number)[] = [
  (u, v) => knit(u, v, 16, 20),
  (u, v) => Math.pow(0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 8), 0.7) * (0.88 + 0.12 * Math.sin(v * Math.PI * 48)),
  (u, v) => { const t = (u * 24 + v * 24) % 1, w = Math.pow(Math.sin(Math.PI * t), 0.7); return w * 0.8 + 0.2 * vn(u, v, 64, 16, 3); },
  (u, v) => fbm(u + 0.03 * vn(u, v, 9, 9, 4), v, 12, 5) * 0.6 + 0.4 * vn(u, v, 48, 20, 6),
  (u, v) => { const [a, b] = cells(u, v, 18, 7); return Math.min(1, (b - a) * 2.4) * 0.8 + 0.2 * fbm(u, v, 10, 8); },
  // Skin: pores of uneven depth in a faintly uneven surface.
  (u, v) => { const pit = (f: number, s: number, r: number) => { const [a] = cells(u, v, f, s); return Math.exp(-((a / r) ** 2)) * (0.35 + 0.65 * vn(u, v, f, f, s + 3)); }; return Math.max(0, 0.86 - 0.62 * pit(20, 11, 0.24) - 0.4 * pit(31, 61, 0.22)) - 0.16 * fbm(u, v, 9, 12); },
  (u, v) => { const a = fbm(u, v, 5, 13); return Math.abs(a - 0.5) * 2 * 0.7 + 0.3 * ((u * 32) % 1 > 0.5 !== (v * 32) % 1 > 0.5 ? 1 : 0.6); },
  (u, v) => vn(u, v, 32, 2, 14) * 0.5 + vn(u, v, 64, 3, 15) * 0.5,
  (u, v) => knit(u, v, 5, 6) * 0.86 + 0.14 * vn(u, v, 50, 50, 16),
  (u, v) => { const [a] = cells(u, v, 9, 17); return Math.min(1, 0.25 + a * a * 1.6) * 0.75 + 0.25 * fbm(u, v, 14, 18); },
  // Coils: little springs seen end on and from the side, each cell turned its own way.
  (u, v) => { let best = 0; const f = 11, X = Math.floor(u * f), Y = Math.floor(v * f); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const cx = wrap(X + i, f), cy = wrap(Y + j, f), dx = u * f - (X + i + 0.2 + 0.6 * hash(cx, cy, 21)), dy = v * f - (Y + j + 0.2 + 0.6 * hash(cx, cy, 22)), d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) / (Math.PI * 2), sp = 0.5 + 0.5 * Math.cos((d * 2.6 - a + hash(cx, cy, 23)) * Math.PI * 2); best = Math.max(best, (0.45 + 0.55 * sp) * Math.max(0, 1 - d * d * 1.15)); } return Math.min(1, best * 1.1) * 0.85 + 0.15 * vn(u, v, 48, 48, 24); },
  // Eyelet mesh: staggered holes in a smooth face.
  (u, v) => { let d = 9; for (const [ox, oy] of [[0, 0], [0.5, 0.5]]) { const x = u * 9 + ox, y = v * 7 + oy; d = Math.min(d, Math.hypot(x - Math.round(x), (y - Math.round(y)) * 1.15)); } return Math.min(1, Math.max(0, (d - 0.15) / 0.17)) * (0.9 + 0.1 * Math.sin(v * Math.PI * 112)); },
  // Brushed fleece: short, soft, no direction.
  (u, v) => 0.5 * vn(u, v, 26, 26, 31) + 0.35 * vn(u, v, 52, 52, 32) + 0.15 * vn(u, v, 7, 7, 33),
];
let detail: THREE.DataArrayTexture | null = null, atlas: THREE.CanvasTexture | null = null;
export function detailTexture() {
  if (detail) return detail;
  const d = new Uint8Array(N * N * LAYERS.length);
  LAYERS.forEach((f, l) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d[l * N * N + y * N + x] = Math.max(0, Math.min(255, f((x + 0.5) / N, (y + 0.5) / N) * 255)); });
  detail = new THREE.DataArrayTexture(d, N, N, LAYERS.length); detail.format = THREE.RedFormat; detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.magFilter = THREE.LinearFilter; detail.generateMipmaps = true; detail.anisotropy = 4; detail.needsUpdate = true;
  return detail;
}
/* Numbers are drawn as our own chamfered block strokes on a 4 x 6 grid; no font needed. */
const DIGITS: number[][][] = [
  [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0]], [[0.8, 1.2, 2.2, 0, 2.2, 6], [0.9, 6, 3.5, 6]], [[0, 1.4, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2.4, 0, 5.2, 0, 6, 4.4, 6]], [[0, 1, 1, 0, 3, 0, 4, 1, 4, 2.1, 3.1, 2.9, 1.5, 2.9], [3.1, 2.9, 4, 3.8, 4, 5, 3, 6, 1, 6, 0, 5]],
  [[3.1, 6, 3.1, 0, 2.7, 0, 0, 3.8, 0, 4.4, 4.5, 4.4]], [[4.1, 0, 0.2, 0, 0.2, 2.6, 3, 2.6, 4, 3.6, 4, 5, 3, 6, 1, 6, 0, 5]], [[3.9, 0.8, 3.1, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 3.6, 3, 2.7, 0.2, 2.7]], [[-0.2, 0, 4, 0, 4, 0.8, 1.6, 6.3]],
  [[1, 2.9, 0.1, 2.1, 0.1, 0.9, 1, 0, 3, 0, 3.9, 0.9, 3.9, 2.1, 3, 2.9, 1, 2.9, 0, 3.8, 0, 5.1, 1, 6, 3, 6, 4, 5.1, 4, 3.8, 3, 2.9]], [[0.1, 5.2, 0.9, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0, 0, 1, 0, 2.4, 1, 3.3, 3.8, 3.3]],
];
export function atlasTexture() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.lineJoin = 'miter'; g.miterLimit = 3; g.lineCap = 'butt'; g.globalCompositeOperation = 'lighter';
  DIGITS.forEach((strokes, i) => { const ox = (i % 8) * 128 + 26, oy = Math.floor(i / 8) * 192 + 27; for (const [w, col] of [[33, '#0f0'], [20, '#f00']] as const) { g.strokeStyle = col; g.lineWidth = w; g.globalCompositeOperation = 'lighter'; for (const s of strokes) { g.beginPath(); for (let k = 0; k < s.length; k += 2) g[k ? 'lineTo' : 'moveTo'](ox + s[k] * 19, oy + s[k + 1] * 23); g.stroke(); } } });
  // Crests: plain geometric badges.
  const crest = [(p: Path2D) => { p.moveTo(-24, 6); p.lineTo(0, -22); p.lineTo(24, 6); p.lineTo(14, 6); p.lineTo(0, -10); p.lineTo(-14, 6); p.rect(-20, 14, 40, 7); }, (p: Path2D) => { p.arc(0, 0, 21, 0, 7); }, (p: Path2D) => { p.moveTo(6, -28); p.lineTo(-16, 4); p.lineTo(-2, 4); p.lineTo(-8, 28); p.lineTo(16, -6); p.lineTo(2, -6); }, (p: Path2D) => { for (let i = 0; i < 10; i++) { const r = i & 1 ? 11 : 26, a = (i * Math.PI) / 5 - Math.PI / 2; p.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }, (p: Path2D) => { p.rect(-22, -22, 18, 18); p.rect(4, 4, 18, 18); p.rect(4, -22, 18, 18); }, (p: Path2D) => { for (let i = 0; i < 3; i++) p.rect(-24, -20 + i * 16, 48, 8); }, (p: Path2D) => { p.moveTo(0, -26); p.lineTo(26, 0); p.lineTo(0, 26); p.lineTo(-26, 0); }, (p: Path2D) => { p.moveTo(-24, 18); p.lineTo(-24, -14); p.lineTo(-12, 2); p.lineTo(0, -20); p.lineTo(12, 2); p.lineTo(24, -14); p.lineTo(24, 18); }];
  crest.forEach((f, i) => { g.save(); g.translate(i * 128 + 64, 448); const shield = new Path2D('M-46,-48 L46,-48 L46,8 Q42,40 0,56 Q-42,40 -46,8 Z'); g.fillStyle = '#0f0'; g.fill(shield); const p = new Path2D(); f(p); g.fillStyle = '#f00'; g.fill(p); g.restore(); });
  atlas = new THREE.CanvasTexture(c); atlas.generateMipmaps = true; atlas.anisotropy = 8; atlas.flipY = false; atlas.colorSpace = THREE.NoColorSpace; return atlas;
}
