// Print shop. Paper, ink wear, halftone and torn edges are generated once at start-up; nothing here is downloaded.
import type { Kit } from '../../shared/types.ts';
type RNG = () => number;
export const rng = (seed: number): RNG => { let a = seed * 2654435769 >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, r: RNG) => void, seed = 7): Promise<string> {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; draw(g, rng(seed));
  return new Promise(ok => c.toBlob(b => ok(b ? `url(${URL.createObjectURL(b)})` : 'none'), 'image/png'));
}
/** Cloudy, fibrous grain. Tiles: everything that crosses an edge is drawn again on the other side. */
function paper(g: CanvasRenderingContext2D, r: RNG) {
  const S = g.canvas.width; g.clearRect(0, 0, S, S);
  const wrap = (x: number, y: number, m: number, f: (x: number, y: number) => void) => { for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) if (x + dx > -m && x + dx < S + m && y + dy > -m && y + dy < S + m) f(x + dx, y + dy); };
  for (let i = 0; i < 46; i++) { const x = r() * S, y = r() * S, R = 30 + r() * 90, d = r() > .5, a = .018 + r() * .03; wrap(x, y, R, (X, Y) => { const q = g.createRadialGradient(X, Y, 0, X, Y, R); q.addColorStop(0, d ? `rgba(60,40,15,${a})` : `rgba(255,255,255,${a * 2})`); q.addColorStop(1, 'rgba(120,90,40,0)'); g.fillStyle = q; g.fillRect(X - R, Y - R, 2 * R, 2 * R); }); }
  for (let i = 0; i < 900; i++) { const x = r() * S, y = r() * S, a = r() * 7, l = 2 + r() * 9; g.strokeStyle = r() > .5 ? `rgba(50,35,15,${.03 + r() * .07})` : `rgba(255,255,255,${.06 + r() * .12})`; g.lineWidth = .4 + r() * .7; wrap(x, y, 12, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * .6 + r() * 3, Y + Math.sin(a) * l * .6, X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }); }
  // creases left by the paste brush
  for (let i = 0; i < 5; i++) { const y = r() * S, a = .05 + r() * .06; g.lineWidth = 1; for (const o of [0, 1.4]) { g.strokeStyle = o ? `rgba(255,255,255,${a * 1.6})` : `rgba(40,25,10,${a})`; g.beginPath(); g.moveTo(0, y + o); g.bezierCurveTo(S * .3, y + 14 + o, S * .6, y - 12 + o, S, y + o); g.stroke(); } }
}
/** Opaque where the ink took, holes where it did not. Used as a mask on big type. */
function worn(g: CanvasRenderingContext2D, r: RNG) {
  const S = g.canvas.width; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'destination-out';
  // Wear comes in patches: fine grit thick in the middle, a few flakes, never an even spatter.
  for (let k = 0; k < 34; k++) { const cx = r() * S, cy = r() * S, R = 14 + r() * 60, n = 30 + r() * 110; for (let i = 0; i < n; i++) { const a = r() * 7, d = R * r() ** .8, x = cx + Math.cos(a) * d * 1.6, y = cy + Math.sin(a) * d * .7, q = .3 + r() ** 4 * 1.3; g.globalAlpha = .35 + r() * .65; g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + q * 1.7 * r(), y); g.lineTo(x + q * r(), y + q); g.lineTo(x - q * 1.5, y + q * .3); g.fill(); } }
  for (let i = 0; i < 26; i++) { g.globalAlpha = .3 + r() * .4; g.lineWidth = .5 + r(); g.beginPath(); const x = r() * S, y = r() * S; g.moveTo(x, y); g.lineTo(x + (r() - .5) * 90, y + (r() - .5) * 26); g.stroke(); }
}
/** Real halftone: dot area follows tone, 45 degree screen. Tiles sideways. Alpha only, so CSS picks the ink. */
function dots(g: CanvasRenderingContext2D, tone: (v: number) => number, cell: number) {
  const W = g.canvas.width, H = g.canvas.height, s = cell / 2;
  for (let j = -1; j * s < H + cell; j++) for (let i = -1; i * s < W + cell; i++) { if ((i + j) & 1) continue; const y = j * s, t = Math.max(0, Math.min(1, tone(y / H))); if (t < .015) continue; g.beginPath(); g.arc(i * s, y, Math.sqrt(t) * cell * .56, 0, 7); g.fill(); }
}
function radial(g: CanvasRenderingContext2D, cell: number) {
  const S = g.canvas.width, s = cell / 2; for (let j = 0; j * s < S; j++) for (let i = 0; i * s < S; i++) { if ((i + j) & 1) continue; const x = i * s, y = j * s, d = Math.hypot(x - S / 2, y - S / 2) / (S / 2), t = Math.max(0, Math.min(1, (1 - d) * 1.9)); if (t < .02) continue; g.beginPath(); g.arc(x, y, Math.sqrt(t) * cell * .56, 0, 7); g.fill(); }
}
export async function printTextures(): Promise<void> {
  const low = Math.min(innerWidth, innerHeight) < 500, set = (k: string, v: string) => document.documentElement.style.setProperty(k, v), cell = low ? 8 : 12;
  const jobs: [string, Promise<string>][] = [
    ['--paper', canvas(low ? 256 : 512, low ? 256 : 512, paper, 11)],
    ['--worn', canvas(512, 512, worn, 5)],
    ['--dots-up', canvas(cell * 20, low ? 400 : 900, g => dots(g, v => v * v, cell))],
    ['--dots-down', canvas(cell * 20, low ? 400 : 900, g => dots(g, v => (1 - v) ** 2, cell))],
    ['--dots-flat', canvas(cell * 4, cell * 4, g => dots(g, () => .2, cell))],
    ['--dots-sun', canvas(low ? 480 : 960, low ? 480 : 960, g => radial(g, low ? 9 : 14))],
  ];
  for (const [k, p] of jobs) set(k, await p);
}

/** Torn edge as a clip-path. Edges: t r b l. Depth in rem, so rips keep their size on any element. */
export function torn(seed: number, edges = 'trbl', depth = .55, step = 2.6): string {
  const r = rng(seed + 3), pts: string[] = []; const n = (l: number) => Math.max(6, Math.round(100 / l));
  const N = n(step); let bite = 0;
  const d = () => { bite = bite * .55 + (r() - .35) * .7; return (Math.max(0, Math.min(1, .25 + bite)) * depth).toFixed(2) + 'rem'; };
  const side = (on: boolean, f: (p: string, d: string) => string) => { for (let i = 0; i <= N; i++) { const p = Math.max(0, Math.min(100, i / N * 100 + (i && i < N ? (r() - .5) * 60 / N : 0))).toFixed(1) + '%'; if (on || i === 0 || i === N) pts.push(f(p, on ? d() : '0rem')); } };
  side(edges.includes('t'), (p, e) => `${p} ${e}`); side(edges.includes('r'), (p, e) => `calc(100% - ${e}) ${p}`);
  side(edges.includes('b'), (p, e) => `calc(100% - ${p}) calc(100% - ${e})`); side(edges.includes('l'), (p, e) => `${e} calc(100% - ${p})`);
  return `polygon(${pts.join(',')})`;
}

const S = (vb: string, body: string, cls = '') => `<svg class="${cls}" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
/** The mark: a crab in profile-free linocut, claws up, ball held where a shell would be. */
export const CRAB = (cls = 'crab') => S('0 0 200 150', `<g fill="currentColor"><path d="M54 78c0-22 21-37 46-37s46 15 46 37-20 41-46 41-46-19-46-41z"/>
<path d="M58 62C44 56 37 47 36 37c-9 1-19-4-23-13C8 13 12 4 20 1c-2 9 1 15 8 18 1-8 6-15 15-17 10 6 13 18 6 28-1 9 5 17 18 23zM142 62c14-6 21-15 22-25 9 1 19-4 23-13 5-11 1-20-7-23 2 9-1 15-8 18-1-8-6-15-15-17-10 6-13 18-6 28 1 9-5 17-18 23z"/>
<path d="M55 84L28 78 8 92l4 4 18-9 26 7zM57 97l-25 2-16 19 5 3 15-14 25-1zM66 109l-20 11-6 21 6 1 7-17 20-8zM145 84l27-6 20 14-4 4-18-9-26 7zM143 97l25 2 16 19-5 3-15-14-25-1zM134 109l20 11 6 21-6 1-7-17-20-8z"/>
<path d="M82 45l-5-19 6-1 6 18zM118 45l5-19-6-1-6 18z"/><circle cx="79" cy="21" r="8"/><circle cx="121" cy="21" r="8"/></g>
<g fill="var(--hole,#f1e7d2)"><circle cx="81" cy="20" r="3.4"/><circle cx="119" cy="20" r="3.4"/><path d="M100 60l13 9.500-5 15.500H92l-5-15.500z"/><path d="M100 57v-9M116 68l11-5M110 87l8 11M90 87l-8 11M84 68l-11-5" stroke="var(--hole,#f1e7d2)" stroke-width="3.6" fill="none"/><path d="M86 106q14 8 28 0" stroke="var(--hole,#f1e7d2)" stroke-width="3.6" fill="none" stroke-linecap="round"/></g>`, cls);

/** Crew crests, one ink each. Index = Kit.crest. */
export const CRESTS: string[] = [
  'M6 40l8-24h20l8 24zM18 10h12v5H18zM12 44h24v3H12z',                                                             // neon sign / stairs
  'M24 3c3 0 5 2 5 5 0 2-1 4-3 5v4h8v4h-8v18c7-1 11-5 12-11l-4 2 6-9 5 10-4-2c-2 10-8 15-17 15S9 39 7 29l-4 2 5-10 6 9-4-2c1 6 5 10 12 11V21h-8v-4h8v-4c-2-1-3-3-3-5 0-3 2-5 5-5z', // anchor
  'M24 6c10 0 18 8 18 18s-8 18-18 18S6 34 6 24 14 6 24 6zm-12 12c8-6 18-6 24 2l2-2C31 9 18 8 11 16zm-2 8c10-6 20-5 27 3l1-3c-8-8-19-8-28-3zm3 9c8-4 15-3 21 2l2-2c-7-5-15-6-24-3zM40 38l6 7-2 1-6-6z', // wool
  'M10 18h28L33 45H15zM8 12h32v4H8zM20 3h8l2 8H18z',                                                                  // milk bottle / cone
  'M28 2L9 27h12l-4 19 21-27H25z',                                                                                    // bolt
  'M24 4c7 10 13 17 13 25a13 13 0 01-26 0c0-8 6-15 13-25z',                                                          // drop
  'M6 14h5v5h9v-5h5v5h9v-5h5v28h-5v-6h-9v6h-5v-6h-9v6H6zm5 10v7h9v-7zm14 0v7h9v-7z',                               // gate
  'M4 44V22l10-8v8l10-8v8l10-8v8l10-8v30zM10 30v6h6v-6zm11 0v6h6v-6zm11 0v6h6v-6z',                                 // tin shed
];
export const crest = (i: number, cls = 'crest') => S('0 0 48 48', `<path fill-rule="evenodd" fill="currentColor" d="${CRESTS[((i % 8) + 8) % 8]}"/>`, cls);

/** Power-up icons in POWERUPS order. */
const POW = [
  '<path d="M8 16h26v14a10 10 0 01-10 10h-6A10 10 0 018 30zM34 19h4a5 5 0 010 12h-4v-4h3a2 2 0 000-4h-3zM15 4q4 4 0 9M24 4q4 4 0 9" /><path d="M15 4q4 4 0 9M24 4q4 4 0 9" fill="none" stroke="currentColor" stroke-width="3"/>',
  '<path d="M14 4h15v24c5 1 13 3 14 10v5H14zM14 45h29v2H14z"/><path d="M14 12h15" stroke="var(--hole,#f1e7d2)" stroke-width="3"/>',
  '<path d="M6 30C6 12 42 12 42 30" fill="none" stroke="currentColor" stroke-width="5"/><path d="M14 34c0-10 20-10 20 0" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="24" cy="40" r="5"/>',
  '<path d="M17 4c10-2 15 8 13 18-1 8 1 20-7 21-9 1-9-10-10-18C12 16 9 6 17 4z"/><path d="M22 11l-6 10M22 11l5 10" stroke="var(--hole,#f1e7d2)" stroke-width="3" fill="none"/>',
  '<path d="M4 34h40l-4 8H8zM8 31c-2-8 4-10 8-9 1-8 14-8 16 0 6-2 10 3 8 9z"/><circle cx="24" cy="12" r="4"/>',
  '<path d="M6 20h26v10a9 9 0 01-9 9h-8a9 9 0 01-9-9zM32 23h4a4 4 0 010 9h-4zM4 42h32v3H4z"/><path d="M18 4v11M18 4h9v7h-9" stroke="currentColor" stroke-width="2.500" fill="none"/>',
  '<path d="M12 18c-5-6 2-12 7-9 3-6 12-5 13 0 7-2 11 5 7 10 3 6-3 11-8 9-4 5-12 4-14 0-6 2-10-5-5-10z"/><path d="M4 16l9-2 2 9-6 4z"/><path d="M17 30v12M23 31v11M29 30v12" stroke="currentColor" stroke-width="3.400"/>',
  '<path d="M16 4h13v18c4 2 12 3 13 9v4H12V22z"/><path d="M12 38h30v5H12zM14 46h26v1H14z"/>',
];
export const powerIcon = (i: number) => S('0 0 48 48', `<g fill="currentColor">${POW[i] ?? ''}</g>`, 'pow');

/** Marker scrawl. */
export const SCRIB = {
  arrow: S('0 0 100 40', '<path d="M3 24C24 9 55 6 92 21M76 6l18 15-22 12" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>', 'scrib'),
  under: S('0 0 200 20', '<path d="M3 9c50-6 120-7 194-3M30 17c50-5 90-6 140-4" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>', 'scrib'),
  ring: S('0 0 200 80', '<path d="M150 8C90-3 12 8 5 38c-6 30 60 38 105 35 50-3 88-18 84-42C190 8 120 2 62 14" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>', 'scrib'),
  cross: S('0 0 60 60', '<path d="M8 7c14 14 30 32 45 46M52 8C38 22 22 38 7 53" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>', 'scrib'),
  tick: S('0 0 60 60', '<path d="M7 32l16 18C28 32 40 16 54 7" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>', 'scrib'),
};

/** A crew's shirt laid flat: body, sleeves, collar and the pattern the players wear. */
let shirts = 0;
export function shirt(k: Kit, cls = 'shirt'): string {
  const id = 'sh' + (++shirts), { primary: a, secondary: b, accent: c } = k, body = 'M36 12L20 18 4 40l15 11 7-8v49h48V43l7 8 15-11-16-22-16-6q-14 11-28 0z', bars = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const pat: Record<Kit['pattern'], string> = {
    plain: '', sash: `<path d="M20 14l12-4 48 62v22z" fill="${b}"/>`, hoops: bars(5, i => `<path d="M0 ${24 + i * 15}h100v7.500H0z" fill="${b}"/>`), stripes: bars(5, i => `<path d="M${27 + i * 10.500} 0h5v100h-5z" fill="${b}"/>`), halves: `<path d="M50 0h50v100H50z" fill="${b}"/>`,
    checks: bars(42, i => { const x = i % 6, y = i / 6 | 0; return (x + y) % 2 ? '' : `<path d="M${26 + x * 8} ${12 + y * 12}h8v12h-8z" fill="${b}"/>`; }), fade: bars(6, i => `<path d="M0 ${44 + i * 9}h100v${3 + i * 1.3}H0z" fill="${b}"/>`), splat: `<g fill="${b}"><circle cx="38" cy="40" r="9"/><circle cx="60" cy="58" r="13"/><circle cx="36" cy="72" r="6"/><circle cx="66" cy="32" r="5"/><circle cx="50" cy="84" r="8"/><circle cx="14" cy="36" r="5"/></g>`,
  };
  return S('0 0 100 98', `<clipPath id="${id}"><path d="${body}"/></clipPath><path d="${body}" fill="${a}"/><g clip-path="url(#${id})">${pat[k.pattern] ?? ''}<path d="M4 40l15 11 4-5L8 34zM96 40L81 51l-4-5 15-12z" fill="${c}"/><path d="M74 43v49h-9q6-26 3-50zM26 43v49h3q-2-26 0-50z" fill="#14110f" opacity=".16"/></g><path d="M36 12q14 11 28 0l-3-2q-11 8-22 0z" fill="${c}"/><path d="${body}" fill="none" stroke="#14110f" stroke-width="2.600" stroke-linejoin="round"/><g transform="translate(56 30) scale(.24)" color="${c}" stroke="#14110f" stroke-width="3"><path fill-rule="evenodd" fill="currentColor" d="${CRESTS[((k.crest % 8) + 8) % 8]}"/></g>`, cls);
}
