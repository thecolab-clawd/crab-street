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
/* Numbers are our own: even strokes with rounded corners on a 4 x 6 grid; no font needed. A stroke is [x, y, corner radius] ... */
type Dot = [number, number, number?]; const O = 1.45, DIGITS: { s: Dot[]; loop?: boolean }[][] = [
  [{ s: [[2, 0], [4, 0, O], [4, 6, O], [0, 6, O], [0, 0, O]], loop: true }], [{ s: [[0.6, 1.35], [2.5, 0, 0.15], [2.5, 6.55]] }], [{ s: [[0, 1.7], [0, 0, O], [4, 0, O], [4, 2.7, 1.1], [0, 5.3, 0.5], [0, 6], [4.5, 6]] }], [{ s: [[0, 1.5], [0, 0, O], [4, 0, O], [4, 2.85, 1.2], [1.4, 2.85]] }, { s: [[1.4, 2.85], [4, 2.85, 1.2], [4, 6, O], [0, 6, O], [0, 4.5]] }],
  [{ s: [[3.1, 6.55], [3.1, 0, 0.1], [2.7, 0, 0.3], [0, 4.6, 0.2], [4.6, 4.6]] }], [{ s: [[4.3, 0], [0.3, 0], [0.1, 2.75], [4, 2.45, 1.4], [4, 6, O], [0, 6, O], [0, 4.6]] }], [{ s: [[4, 1.4], [4, 0, O], [0, 0, O], [0, 6, O], [4, 6, O], [4, 2.7, O], [0.4, 2.7]] }], [{ s: [[-0.4, 0], [4, 0], [1.3, 6.55]] }],
  [{ s: [[2, 2.85], [3.8, 2.85, 1.2], [3.8, 0, 1.3], [0.2, 0, 1.3], [0.2, 2.85, 1.2]], loop: true }, { s: [[2, 2.85], [4, 2.85, 1.3], [4, 6, O], [0, 6, O], [0, 2.85, 1.3]], loop: true }], [{ s: [[0, 4.6], [0, 6, O], [4, 6, O], [4, 0, O], [0, 0, O], [0, 3.3, O], [3.6, 3.3]] }],
];
/* Badges, about 60 across: roof, moon, bolt, star, anchor, waves, claw, crown. */
const BADGES: ((g: CanvasRenderingContext2D) => void)[] = [
  g => { g.moveTo(-26, 2); g.lineTo(0, -22); g.lineTo(26, 2); g.lineTo(17, 2); g.lineTo(0, -13); g.lineTo(-17, 2); g.closePath(); g.rect(-15, 6, 9, 17); g.rect(-3, 0, 8, 23); g.rect(8, 6, 8, 17); }, g => { g.arc(-3, 0, 23, 0.75, 5.53); g.arc(8, 0, 17, 5.1, 1.18, true); g.closePath(); }, g => { g.moveTo(7, -28); g.lineTo(-17, 4); g.lineTo(-3, 4); g.lineTo(-8, 28); g.lineTo(17, -6); g.lineTo(3, -6); g.closePath(); },
  g => { for (let i = 0; i < 10; i++) { const r = i & 1 ? 11 : 26, a = (i * Math.PI) / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }, g => { g.rect(-3.5, -14, 7, 38); g.rect(-14, -9, 28, 6); g.moveTo(8, -20); g.arc(0, -20, 8, 0, 7); g.moveTo(-26, 6); g.quadraticCurveTo(-22, 27, 0, 27); g.quadraticCurveTo(22, 27, 26, 6); g.lineTo(18, 10); g.quadraticCurveTo(14, 19, 0, 19); g.quadraticCurveTo(-14, 19, -18, 10); g.closePath(); },
  g => { for (const y of [-15, 1, 17]) { g.moveTo(-27, y); g.bezierCurveTo(-18, y - 13, -9, y - 13, 0, y); g.bezierCurveTo(9, y + 9, 18, y + 9, 27, y - 3); g.lineTo(27, y + 5); g.bezierCurveTo(18, y + 17, 9, y + 17, 0, y + 8); g.bezierCurveTo(-9, y - 4, -18, y - 4, -27, y + 8); g.closePath(); } },
  g => { g.moveTo(-9, 27); g.bezierCurveTo(-31, 12, -28, -19, -6, -27); g.bezierCurveTo(-14, -12, -9, -3, -1, 1); g.bezierCurveTo(1, -10, 7, -18, 18, -21); g.bezierCurveTo(27, 0, 19, 20, 5, 27); g.closePath(); }, g => { g.moveTo(-25, 20); g.lineTo(-27, -14); g.lineTo(-13, 0); g.lineTo(0, -22); g.lineTo(13, 0); g.lineTo(27, -14); g.lineTo(25, 20); g.closePath(); },
];
const SHIELDS = ['M-44,-50 Q-22,-44 0,-54 Q22,-44 44,-50 L44,4 Q40,38 0,56 Q-40,38 -44,4 Z', 'M0,-54 A54,54 0 1 1 -0.1,-54 Z', 'M-46,-50 L46,-50 L46,10 L0,56 L-46,10 Z', 'M0,-56 L48,-28 L48,28 L0,56 L-48,28 L-48,-28 Z'];
export function atlasTexture() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.lineCap = 'butt'; g.globalCompositeOperation = 'lighter';
  const cell = (i: number) => [(i % 8) * 128 + 26, Math.floor(i / 8) * 192 + 27] as const;
  DIGITS.forEach((strokes, i) => { const [ox, oy] = cell(i); for (const [w, col] of [[37, '#0f0'], [26, '#f00']] as const) { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'miter'; g.miterLimit = 6; g.beginPath(); for (const { s, loop } of strokes) { const at = (k: number) => { const d = s[k % s.length]; return [ox + d[0] * 19, oy + d[1] * 23, (d[2] ?? 0) * 19] as const; }, [x0, y0] = at(0); g.moveTo(x0, y0); for (let k = 1; k < s.length + (loop ? 1 : 0); k++) { const [x, y, r] = at(k); if (r && (loop || k < s.length - 1)) { const [u, v] = at(k + 1); g.arcTo(x, y, u, v, r); } else g.lineTo(x, y); } if (loop) g.closePath(); } g.stroke(); } });
  // The maker's mark: a claw in three strokes.
  { const [ox, oy] = cell(10); g.save(); g.translate(ox + 38, oy + 69); g.scale(1.5, 1.5); g.fillStyle = '#f00'; for (const k of [0, 1, 2]) { g.beginPath(); g.moveTo(-26 + k * 17, 14); g.lineTo(-12 + k * 17, -14 - k * 5); g.lineTo(-1 + k * 17, -14 - k * 5); g.lineTo(-15 + k * 17, 14); g.fill(); } g.restore(); }
  // Crests: blue is the border, green the field, red the badge and a line across the head of the shield.
  BADGES.forEach((f, i) => { const p = new Path2D(SHIELDS[i % 4]); g.save(); g.translate(i * 128 + 64, 448); g.fillStyle = '#00f'; g.fill(p); g.save(); g.scale(0.88, 0.88); g.fillStyle = '#0f0'; g.fill(p); g.restore(); g.fillStyle = '#f00'; g.save(); g.scale(0.9, 0.9); g.beginPath(); f(g); g.fill('evenodd'); g.restore(); g.restore(); });
  atlas = new THREE.CanvasTexture(c); atlas.generateMipmaps = true; atlas.anisotropy = 8; atlas.flipY = false; atlas.colorSpace = THREE.NoColorSpace; return atlas;
}
